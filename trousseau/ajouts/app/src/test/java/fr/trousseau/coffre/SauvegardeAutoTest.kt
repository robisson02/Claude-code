// SPDX-License-Identifier: GPL-3.0-only
package fr.trousseau.coffre

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION
import android.content.Intent.FLAG_GRANT_WRITE_URI_PERMISSION
import android.net.Uri
import fr.trousseau.clavier.FauxRangement
import fr.trousseau.clavier.FauxRangement.Conduite
import fr.trousseau.coffre.SauvegardeAuto.Rangement
import java.io.File
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.robolectric.Robolectric
import org.robolectric.Shadows.shadowOf
import org.robolectric.util.ReflectionHelpers

/** La sauvegarde qui se tient à jour toute seule, avec un faux Google Drive qui peut mal se conduire. */
class SauvegardeAutoTest : BancCoffre() {
    private val auto get() = coffre.sauvegarde
    private val etat get() = requireNotNull(auto.etat.value) { "aucune sauvegarde n'est activée" }
    private val droits get() = app.contentResolver.persistedUriPermissions.map { it.uri }
    private lateinit var cle: ByteArray

    @Before fun preparer() {
        FauxRangement.installer(File(app.cacheDir, "rangement"))
        cle = cle()
        for (c in listOf(banque, carte, courriel)) coffre.enregistrer(cle, null, c)
    }

    private fun preparee(motDePasse: String = MDP) = Preparee(PageDeSauvegarde.poser(QUESTION, REPONSE, motDePasse, cle, 100_000), auto.empreinteDeLaCle())
    private fun activer(nom: String = "s.html"): Uri = FauxRangement.fichier(nom).also { assertEquals(Rangement.FAIT, auto.ranger(it, preparee(), false)) }

    /** Ce que verrait la personne sur un ordinateur. */
    private fun surLOrdinateur(nom: String = "s.html", motDePasse: String = MDP) = UnePage.ouvrir(FauxRangement.lire(nom), REPONSE, motDePasse)
    private fun noms(nom: String = "s.html") = surLOrdinateur(nom).map { it.nom }.toSet()

    private val travaux get() = app.getSystemService(JobScheduler::class.java).allPendingJobs
    /** Les tâches de fond du coffre sont finies : ce qu'elles ont décidé est décidé. */
    private fun auCalme() { val fini = java.util.concurrent.CountDownLatch(1); val executeur = ReflectionHelpers.getField<java.util.concurrent.Executor>(coffre, "arrierePlan"); executeur.execute { fini.countDown() }; fini.await() }

    /** Android lance le travail en attente, comme dix secondes plus tard. Rend vrai si c'est fait, faux s'il faudra recommencer. */
    private fun leMomentVenu(tue: Boolean = false): Boolean {
        auCalme()
        val travail = travaux.single()
        app.getSystemService(JobScheduler::class.java).cancel(travail.id)
        if (tue) Coffre.oublier()
        val service = Robolectric.buildService(SauvegardeAutoService::class.java).create().get()
        assertTrue(service.onStartJob(ReflectionHelpers.newInstance(JobParameters::class.java)))
        attendre { shadowOf(service).isJobFinished }
        auCalme()
        return !shadowOf(service).isRescheduleNeeded
    }

    private fun plusTard(jours: Long) { auCalme(); vieillirLaSauvegarde(dossier, jours); relancer(); auCalme() }
    /** Rien à écrire. Android attend seulement [jours] pour laisser Trousseau revoir son fichier. */
    private fun rienQueLaVisite(jours: Long = 7) {
        auCalme()
        val attente = travaux.single().minLatencyMillis - jours * 24 * 3600_000
        assertTrue("${attente / 1000} s", attente in -60_000L..10_000L)
    }

    // ----- la vie ordinaire -----

    @Test fun `activee, puis a jour toute seule`() {
        val avant = System.currentTimeMillis()
        val adresse = activer()
        assertEquals(setOf(banque.propre(), carte.propre(), courriel.propre()), surLOrdinateur().toSet())
        assertTrue(etat.aJour); assertNull(etat.panne); assertTrue(etat.quand in avant..System.currentTimeMillis())
        assertEquals(QUESTION, etat.question); assertEquals("s.html", etat.nom); assertEquals(listOf(adresse), droits)
        rienQueLaVisite()

        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027"))
        auCalme()
        assertFalse(etat.aJour); assertFalse("pas tout de suite", "Boutique Fictive" in noms())
        assertEquals(listOf(10_000L), travaux.map { it.minLatencyMillis }); assertNull("elle attend son heure", travaux.single().requiredNetwork)
        assertTrue(leMomentVenu())
        assertTrue("Boutique Fictive" in noms()); assertTrue(etat.aJour); rienQueLaVisite()
        assertEquals("le même fichier", listOf("s.html"), FauxRangement.dossier.list()!!.toList())

        coffre.supprimer(coffre.fiches.first { it.nom == banque.nom }.id)
        assertTrue(leMomentVenu())
        assertFalse(banque.nom in noms())
    }

    /** Se servir d'une fiche, ou l'enregistrer sans rien y changer, n'envoie rien. */
    @Test fun `rien n'est envoye pour rien`() {
        activer()
        FauxRangement.modes.clear()
        val id = coffre.fiches.first { it.nom == banque.nom }.id
        coffre.noterUsage(id, "com.exemple.boutique"); auCalme()
        assertEquals(listOf("com.exemple.boutique"), coffre.fiche(id)!!.applis)
        assertTrue(etat.aJour); rienQueLaVisite()
        relancer()
        rienQueLaVisite(); assertTrue(etat.aJour); assertEquals(emptyList<String>(), FauxRangement.modes)
    }

    @Test fun `le telephone redemarre avant l'envoi`() {
        activer()
        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027")); auCalme()
        app.getSystemService(JobScheduler::class.java).cancelAll() // Android oublie ce qui attendait
        relancer()
        assertTrue(leMomentVenu())
        assertTrue("Boutique Fictive" in noms())
    }

    /** Android relance Trousseau rien que pour écrire. Lire le coffre prévoit d'ordinaire une mise à jour : ici, ce serait arrêter celle-ci. */
    @Test fun `un processus tout neuf`() {
        activer()
        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027")); auCalme()
        var prevus: List<JobInfo>? = null
        FauxRangement.avantLEcriture = { auCalme(); prevus = travaux }
        assertTrue(leMomentVenu(tue = true))
        assertEquals(emptyList<JobInfo>(), prevus); assertTrue("Boutique Fictive" in noms()); assertTrue(etat.aJour)
    }

    /** Aucune valeur en clair dans ce que Trousseau retient de la sauvegarde. */
    @Test fun `ce qui reste sur le telephone`() {
        activer()
        val garde = File(dossier, "sauvegarde.json").readText()
        for (secret in listOf(REPONSE, "mamiecoeur", MDP, "Tulipe", "4242424242424242", "737", banque.nom)) assertFalse("$secret : $garde", secret in garde)
        assertEquals("rien ailleurs", setOf("coffre.json", "cle.bin", "sauvegarde.json"), dossier.list()!!.toSet())
    }

    @Test fun `le fichier renomme ou deplace dans Drive`() {
        activer()
        FauxRangement.noms["s.html"] = "Mes mots de passe.html"
        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027"))
        assertTrue(leMomentVenu())
        assertEquals("Mes mots de passe.html", etat.nom)
    }

    @Test fun `un coffre vide n'efface pas la derniere copie`() {
        activer()
        for (f in coffre.fiches) coffre.supprimer(f.id)
        auCalme()
        assertTrue(etat.aJour); assertEquals(emptyList<JobInfo>(), travaux); assertEquals(3, surLOrdinateur().size)
        plusTard(8)
        assertEquals(emptyList<JobInfo>(), travaux); assertTrue(auto.mettreAJour()); assertEquals(3, surLOrdinateur().size)
        coffre.enregistrer(cle, null, courriel)
        assertTrue(leMomentVenu())
        assertEquals(setOf(courriel.nom), noms())
    }

    /** Ni en retrouvant son fichier, ni en changeant de mot de passe : ce qu'il contient encore n'est plus nulle part ailleurs. */
    @Test fun `un coffre vide garde son fichier tel quel`() {
        val adresse = activer()
        app.contentResolver.releasePersistableUriPermission(adresse, FLAG_GRANT_READ_URI_PERMISSION or FLAG_GRANT_WRITE_URI_PERMISSION)
        coffre.supprimer(coffre.fiches.first { it.nom == banque.nom }.id)
        assertTrue(leMomentVenu()); assertEquals(Panne.PERDUE, etat.panne)
        for (f in coffre.fiches) coffre.supprimer(f.id)
        val (page, quand) = FauxRangement.lire("s.html")!! to etat.quand
        FauxRangement.modes.clear()
        assertEquals(Rangement.IMPOSSIBLE, auto.ranger(adresse, preparee("un autre mot de passe"), false))
        assertEquals(Panne.PERDUE, etat.panne); assertEquals(emptyList<Uri>(), droits)
        assertEquals(Rangement.FAIT, auto.ranger(adresse, auto.telleQuelle()!!, false))
        assertNull(etat.panne); assertTrue(etat.aJour); assertEquals(0L, etat.depuis); assertEquals(quand, etat.quand); assertEquals(listOf(adresse), droits)
        assertEquals(emptyList<String>(), FauxRangement.modes); assertArrayEquals(page, FauxRangement.lire("s.html"))
        // un endroit neuf, lui, ne fait rien perdre
        assertEquals(Rangement.FAIT, auto.ranger(FauxRangement.fichier("autre.html"), preparee(), false))
        assertEquals(0, surLOrdinateur("autre.html").size); assertArrayEquals(page, FauxRangement.lire("s.html"))
        assertEquals(Rangement.DEJA_UNE_SAUVEGARDE, auto.ranger(adresse, auto.telleQuelle()!!, false))
        coffre.enregistrer(cle, null, courriel)
        assertTrue(leMomentVenu()); assertEquals(setOf(courriel.nom), noms("autre.html"))
    }

    /** Rien ne change dans le coffre, et Drive ne prévient de rien : Trousseau va revoir son fichier chaque semaine. */
    @Test fun `un fichier supprime dans Drive finit par se remarquer`() {
        activer()
        plusTard(6)
        rienQueLaVisite(jours = 1)
        plusTard(2); FauxRangement.modes.clear()
        assertEquals(listOf(10_000L), travaux.map { it.minLatencyMillis })
        assertTrue(leMomentVenu())
        assertNull("il est toujours là", etat.panne); assertEquals(emptyList<String>(), FauxRangement.modes); rienQueLaVisite()
        plusTard(8); FauxRangement.fichier("s.html") // vidé, on ne sait comment
        assertTrue(leMomentVenu())
        assertEquals(3, surLOrdinateur().size)
        plusTard(8); File(FauxRangement.dossier, "s.html").delete()
        assertTrue("jusque-là, tout a l'air d'aller", etat.aJour)
        assertFalse(leMomentVenu())
        assertEquals(Panne.MUETTE, etat.panne); assertTrue(etat.depuis > 0)
    }

    /** Android peut endormir Trousseau des jours entiers : l'écran doit savoir depuis quand le fichier est en retard. */
    @Test fun `depuis quand elle est en retard`() {
        activer(); assertEquals(0L, etat.depuis)
        val avant = System.currentTimeMillis()
        val ajoutee = coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027")); auCalme()
        assertTrue(etat.depuis in avant..System.currentTimeMillis()); assertNull(etat.panne)
        plusTard(1)
        val depuis = etat.depuis; assertTrue(depuis < avant)
        coffre.enregistrer(cle, null, mdp("Autre Boutique", "Mimosa_2028")); auCalme()
        assertEquals("depuis le premier changement", depuis, etat.depuis)
        FauxRangement.conduite = Conduite.HORS_LIGNE
        assertFalse(leMomentVenu()); assertEquals(Panne.MUETTE, etat.panne); assertEquals(depuis, etat.depuis)
        FauxRangement.conduite = Conduite.NORMALE
        assertTrue(auto.mettreAJour()); assertEquals(0L, etat.depuis)
        // en retard, puis comme avant
        coffre.supprimer(ajoutee.id); auCalme(); assertTrue(etat.depuis > 0)
        assertTrue(auto.mettreAJour())
        val passagere = coffre.enregistrer(cle, null, mdp("Passagère", "Mimosa_2029")); auCalme(); assertTrue(etat.depuis > 0)
        coffre.supprimer(passagere.id); auCalme(); assertTrue(etat.aJour); assertEquals(0L, etat.depuis)
    }

    // ----- le fichier ne répond pas -----

    @Test fun `sans reseau, elle reessaie jusqu'a ce que ca marche`() {
        activer()
        val nouvelle = coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027"))
        for (conduite in listOf(Conduite.HORS_LIGNE, Conduite.NE_REND_RIEN, Conduite.REFUSE, Conduite.REND_NUL, Conduite.PLEIN)) {
            FauxRangement.conduite = conduite
            app.getSystemService(JobScheduler::class.java).cancelAll()
            assertFalse("$conduite", auto.mettreAJour())
            assertEquals("$conduite", Panne.MUETTE, etat.panne); assertFalse(etat.aJour); assertTrue(etat.depuis > 0)
            assertEquals("$conduite : elle réessaiera", 1, travaux.size)
        }
        val depuis = etat.depuis
        FauxRangement.conduite = Conduite.HORS_LIGNE
        assertFalse("à recommencer", leMomentVenu())
        assertEquals("le début de la panne, pas la dernière tentative", depuis, etat.depuis)
        // la même fiche retirée entre-temps : le fichier n'avait pas bougé, il est donc à jour
        coffre.supprimer(nouvelle.id); auCalme()
        FauxRangement.conduite = Conduite.NORMALE
        assertTrue(auto.mettreAJour())
        assertNull(etat.panne); assertTrue(etat.aJour); assertEquals(3, surLOrdinateur().size)
    }

    /** Un service qui dit oui et ne garde rien, ou seulement le début. */
    @Test fun `une ecriture qui n'a pas tenu n'est pas annoncee`() {
        for (conduite in listOf(Conduite.NE_GARDE_RIEN, Conduite.GARDE_LA_MOITIE)) {
            FauxRangement.installer(FauxRangement.dossier)
            auto.arreter(); activer()
            coffre.enregistrer(cle, null, mdp("$conduite", "Mimosa_2027"))
            FauxRangement.conduite = conduite
            assertFalse("$conduite", auto.mettreAJour()); assertFalse(etat.aJour)
            FauxRangement.conduite = Conduite.NORMALE
            assertTrue(auto.mettreAJour()); assertTrue("$conduite" in noms())
        }
    }

    @Test fun `coupee au milieu de l'ecriture`() {
        activer()
        val ajoutee = coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027")); auCalme()
        val bon = FauxRangement.lire("s.html")!!
        FauxRangement.avantLEcriture = { throw Error("le téléphone s'éteint") } // ni une Exception, ni rien d'attendu
        try { auto.mettreAJour() } catch (e: Error) { }
        FauxRangement.avantLEcriture = {}
        File(FauxRangement.dossier, "s.html").writeBytes(bon.copyOf(bon.size / 3))
        coffre.supprimer(ajoutee.id) // et le coffre redevient ce que le fichier contenait avant
        relancer()
        assertTrue(leMomentVenu())
        assertEquals(3, surLOrdinateur().size); assertTrue(etat.aJour)
    }

    /** Écrit, mais Trousseau a été fermé avant de le noter : pas de seconde version pour rien. */
    @Test fun `deja ecrite`() {
        activer()
        val note = File(dossier, "sauvegarde.json").readText()
        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027"))
        assertTrue(leMomentVenu())
        val quand = etat.quand
        File(dossier, "sauvegarde.json").writeText(note)
        FauxRangement.modes.clear(); relancer()
        assertTrue(leMomentVenu())
        assertEquals(emptyList<String>(), FauxRangement.modes); assertTrue(etat.aJour); assertEquals(quand, etat.quand)
    }

    @Test fun `le coffre change pendant l'ecriture`() {
        activer()
        coffre.enregistrer(cle, null, mdp("Première", "Mimosa_2027")); auCalme()
        FauxRangement.avantLEcriture = {
            FauxRangement.avantLEcriture = {}
            coffre.enregistrer(cle, null, mdp("Seconde", "Mimosa_2028")); auCalme()
            assertEquals("une écriture en cours ne se remplace pas : Android l'arrêterait", emptyList<JobInfo>(), travaux)
        }
        assertTrue(leMomentVenu())
        assertTrue("Première" in noms()); assertFalse("Seconde" in noms()); assertFalse(etat.aJour)
        assertTrue(leMomentVenu())
        assertTrue("Seconde" in noms()); assertTrue(etat.aJour)
    }

    /** Drive a parfois laissé la fin de l'ancien fichier derrière le nouveau. */
    @Test fun `un service qui ne raccourcit pas le fichier`() {
        repeat(40) { coffre.enregistrer(cle, null, mdp("Fiche $it", "Mimosa_2027")) }
        activer()
        val taille = FauxRangement.lire("s.html")!!.size
        FauxRangement.conduite = Conduite.SANS_COUPER
        for (f in coffre.fiches.filter { it.nom.startsWith("Fiche") }) coffre.supprimer(f.id)
        assertTrue(leMomentVenu())
        assertEquals("jamais plus courte", taille, FauxRangement.lire("s.html")!!.size)
        assertEquals(3, surLOrdinateur().size); assertTrue(etat.aJour)
    }

    @Test fun `un service qui ne connait que w`() {
        FauxRangement.conduite = Conduite.SANS_WT
        activer()
        assertEquals(listOf("wt", "rwt", "w"), FauxRangement.modes)
        assertEquals(3, surLOrdinateur().size)
    }

    // ----- ranger ailleurs, ou autrement -----

    @Test fun `un endroit qui ne garde rien laisse tout comme avant`() {
        val premiere = activer()
        for (conduite in listOf(Conduite.NE_GARDE_RIEN, Conduite.GARDE_LA_MOITIE, Conduite.PLEIN, Conduite.REFUSE, Conduite.REND_NUL, Conduite.HORS_LIGNE)) {
            File(FauxRangement.dossier, "ailleurs").delete()
            val adresse = FauxRangement.fichier("autre.html")
            FauxRangement.conduite = conduite
            assertEquals("$conduite", Rangement.IMPOSSIBLE, auto.ranger(adresse, preparee(), false))
            assertEquals("$conduite", premiere, etat.adresse); assertEquals(listOf(premiere), droits)
            if (conduite != Conduite.HORS_LIGNE) assertNull("$conduite : il reste un fichier qui passerait pour une sauvegarde", FauxRangement.lire("autre.html"))
        }
        FauxRangement.conduite = Conduite.NORMALE
        assertTrue(etat.aJour); assertEquals(3, surLOrdinateur().size)
    }

    @Test fun `un autre endroit, avec la meme question et le meme mot de passe`() {
        activer()
        val autre = FauxRangement.fichier("autre.html")
        assertEquals(Rangement.FAIT, auto.ranger(autre, auto.telleQuelle()!!, false))
        assertEquals(autre, etat.adresse); assertEquals("le droit sur l'ancien est rendu", listOf(autre), droits)
        assertEquals(3, surLOrdinateur("autre.html").size); assertEquals("l'ancien fichier reste", 3, surLOrdinateur().size)
        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027"))
        assertTrue(leMomentVenu())
        assertEquals(4, surLOrdinateur("autre.html").size); assertEquals(3, surLOrdinateur().size)
    }

    @Test fun `changer de mot de passe`() {
        val adresse = activer()
        assertEquals(Rangement.FAIT, auto.ranger(adresse, preparee("un autre mot de passe"), false))
        assertEquals(3, surLOrdinateur(motDePasse = "un autre mot de passe").size)
        assertTrue(runCatching { surLOrdinateur() }.exceptionOrNull() is MauvaisSecret)
        assertTrue(etat.aJour); assertEquals(listOf(adresse), droits)
    }

    /** Trousseau peut être tué au milieu : il le saura en revenant, jusqu'à ce que la personne l'ait lu. */
    @Test fun `un changement dont personne ne connait la fin`() {
        val adresse = activer(); assertFalse(etat.changement)
        auto.noterUnChangement(true); assertTrue(etat.changement)
        relancer(); auCalme(); assertTrue(etat.changement)
        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027")); assertTrue(leMomentVenu()); assertTrue(etat.aJour)
        assertTrue("la mise à jour d'après n'y change rien", etat.changement)
        auto.noterUnChangement(false); relancer(); assertFalse(etat.changement)
        auto.noterUnChangement(true); assertEquals(Rangement.FAIT, auto.ranger(adresse, preparee("un autre mot de passe"), false)); assertFalse(etat.changement)
        relancer(); assertFalse(etat.changement)
        auto.arreter(); auto.noterUnChangement(true); assertNull(auto.etat.value)
    }

    /** On annonce « rien n'a changé » : l'ancien mot de passe doit donc rouvrir le fichier, quoi qu'il y soit resté. */
    @Test fun `changer de mot de passe, sans reseau au milieu`() {
        val adresse = activer()
        // le nouveau fichier est bien parti, mais ne se relit pas
        FauxRangement.avantLEcriture = { FauxRangement.conduite = Conduite.NE_REND_RIEN; FauxRangement.avantLEcriture = {} }
        assertEquals(Rangement.IMPOSSIBLE, auto.ranger(adresse, preparee("un autre mot de passe"), false))
        assertFalse(etat.aJour)
        // la personne recommence, et cette fois rien ne part : le fichier a toujours la serrure du premier essai
        FauxRangement.conduite = Conduite.REFUSE
        assertEquals(Rangement.IMPOSSIBLE, auto.ranger(adresse, preparee("encore un autre mot de passe"), false))
        FauxRangement.conduite = Conduite.NORMALE
        assertEquals("le fichier a déjà la nouvelle serrure", 3, surLOrdinateur(motDePasse = "un autre mot de passe").size)
        relancer()
        assertTrue(leMomentVenu())
        assertEquals(3, surLOrdinateur().size); assertTrue(etat.aJour); assertNull(etat.panne)
    }

    @Test fun `arreter`() {
        activer()
        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027")); auCalme()
        auto.arreter()
        assertNull(auto.etat.value); assertEquals(emptyList<JobInfo>(), travaux); assertEquals(emptyList<Uri>(), droits)
        assertEquals("le fichier reste", 3, surLOrdinateur().size)
        relancer(); auCalme()
        assertNull(auto.etat.value); assertEquals(emptyList<JobInfo>(), travaux)
        assertFalse(File(dossier, "sauvegarde.json").exists())
    }

    /** Sans réseau, Drive montre des fichiers qu'il ne peut pas rendre. Celui-ci peut être la seule copie du coffre d'un autre téléphone. */
    @Test fun `un fichier qui ne se lit pas n'est pas remplace`() {
        activer()
        val page = UnePage.faire(listOf(courriel))
        val autre = FauxRangement.fichier("autre.html", page)
        FauxRangement.conduite = Conduite.NE_REND_RIEN
        assertEquals(Rangement.IMPOSSIBLE, auto.ranger(autre, preparee(), false))
        assertArrayEquals(page, FauxRangement.lire("autre.html")); assertEquals("s.html", etat.nom)
        // tout juste créé, un fichier ne se lit pas toujours : mais celui-là est vide
        FauxRangement.avantLEcriture = { FauxRangement.conduite = Conduite.NORMALE }
        assertEquals(Rangement.FAIT, auto.ranger(FauxRangement.fichier("neuf.html"), preparee(), false)); assertEquals(3, surLOrdinateur("neuf.html").size)
    }

    // ----- ce qui arrête tout -----

    @Test fun `Android ne donne plus acces au fichier`() {
        val adresse = activer()
        app.contentResolver.releasePersistableUriPermission(adresse, FLAG_GRANT_READ_URI_PERMISSION or FLAG_GRANT_WRITE_URI_PERMISSION)
        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027"))
        assertTrue("inutile de recommencer", leMomentVenu())
        assertEquals(Panne.PERDUE, etat.panne)
        relancer(); auCalme(); assertEquals(emptyList<JobInfo>(), travaux)
        // la personne retrouve le fichier
        assertEquals(Rangement.FAIT, auto.ranger(adresse, auto.telleQuelle()!!, false))
        assertNull(etat.panne); assertEquals(4, surLOrdinateur().size); assertEquals(listOf(adresse), droits)
    }

    /** Un autre téléphone écrit dans ce fichier : le dernier arrivé garde la place. */
    @Test fun `un autre telephone a pris le fichier`() {
        activer()
        val page = UnePage.faire(listOf(courriel))
        val adresse = FauxRangement.fichier("s.html", page)
        assertEquals("en changeant de mot de passe, avant de s'en être aperçu", Rangement.DEJA_UNE_SAUVEGARDE, auto.ranger(adresse, preparee("un autre mot de passe"), false))
        assertArrayEquals(page, FauxRangement.lire("s.html"))
        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027"))
        assertTrue(leMomentVenu())
        assertEquals(Panne.PRISE, etat.panne); assertArrayEquals(page, FauxRangement.lire("s.html"))
        // y ranger la sienne demande de l'avoir ouverte
        assertEquals(Rangement.DEJA_UNE_SAUVEGARDE, auto.ranger(adresse, preparee(), false)); assertArrayEquals(page, FauxRangement.lire("s.html"))
        assertEquals(Panne.PRISE, etat.panne)
        assertEquals(Rangement.FAIT, auto.ranger(adresse, preparee(), true)); assertEquals(4, surLOrdinateur().size); assertNull(etat.panne)
    }

    /** Le pire cas : les secrets sont perdus ici, et le fichier est le seul à les avoir encore. */
    @Test fun `des secrets perdus ici restent dans le fichier`() {
        val adresse = activer()
        val page = FauxRangement.lire("s.html")!!
        FauxMagasin.cles.clear(); coffre.abandonnerSecretsPerdus(); auCalme()
        assertEquals(2, coffre.fiches.count { it.aCompleter })
        assertEquals(Panne.GARDEE, etat.panne); assertEquals(emptyList<JobInfo>(), travaux)
        cle = cle(); coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027")); auCalme()
        relancer(); auCalme()
        assertEquals(Panne.GARDEE, etat.panne); assertEquals(emptyList<JobInfo>(), travaux)
        assertTrue(auto.mettreAJour()); assertArrayEquals(page, FauxRangement.lire("s.html"))
        assertEquals("la clé n'est plus la même", Rangement.IMPOSSIBLE, auto.ranger(adresse, auto.telleQuelle()!!, false)); assertEquals(Panne.GARDEE, etat.panne)
        assertEquals("même en choisissant de nouveau ce fichier", Rangement.DEJA_UNE_SAUVEGARDE, auto.ranger(adresse, preparee(), false))
        assertArrayEquals(page, FauxRangement.lire("s.html"))
        // restaurée, elle peut continuer
        coffre.importer(cle, surLOrdinateur())
        assertEquals(Rangement.FAIT, auto.ranger(adresse, preparee(), true))
        assertNull(etat.panne); assertEquals(4, surLOrdinateur().size)
        assertTrue(surLOrdinateur().any { it.parties[Partie.MOT_DE_PASSE] == banque.propre().parties[Partie.MOT_DE_PASSE] })
    }

    @Test fun `un coffre illisible mis de cote`() {
        activer()
        val page = FauxRangement.lire("s.html")!!
        fichier.writeText("abîmé"); relancer(); auCalme()
        assertEquals(EtatCoffre.Illisible, coffre.etat.value)
        assertTrue("la visite prévue avant n'y change rien", leMomentVenu()); assertArrayEquals(page, FauxRangement.lire("s.html")); assertEquals(emptyList<JobInfo>(), travaux)
        coffre.mettreDeCoteFichierIllisible()
        assertEquals(Panne.GARDEE, etat.panne)
        coffre.enregistrer(null, null, courriel); auCalme()
        assertTrue(auto.mettreAJour()); assertArrayEquals(page, FauxRangement.lire("s.html"))
    }

    /** Sans rien de scellé, le coffre peut changer de clé sans que rien ne soit perdu : seule la sauvegarde ne suivrait plus. */
    @Test fun `une nouvelle cle du coffre`() {
        val adresse = activer()
        for (f in coffre.fiches.filter { it.scelle != null }) coffre.supprimer(f.id)
        assertTrue(leMomentVenu())
        FauxMagasin.cles.clear(); cle = cle()
        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027"))
        assertTrue(leMomentVenu())
        assertEquals(Panne.AUTRE_CLE, etat.panne)
        assertEquals("avec l'ancienne serrure, ces fiches seraient illisibles", Rangement.IMPOSSIBLE, auto.ranger(adresse, auto.telleQuelle()!!, true))
        assertEquals(Panne.AUTRE_CLE, etat.panne)
        assertEquals(Rangement.FAIT, auto.ranger(adresse, preparee(), true))
        assertNull(etat.panne)
        assertEquals("Mimosa_2027", surLOrdinateur().first { it.nom == "Boutique Fictive" }.parties[Partie.MOT_DE_PASSE])
    }

    /** « Ce fichier serait perdu avec le téléphone. » */
    @Test fun `sur le telephone ou pas`() {
        for (local in listOf("com.android.externalstorage.documents", "com.android.providers.downloads.documents", "com.android.providers.media.documents"))
            assertTrue(SauvegardeAuto.surLeTelephone(Uri.parse("content://$local/document/x")))
        for (enLigne in listOf("com.google.android.apps.docs.storage", "com.google.android.apps.docs.storage.legacy", "essai.rangement"))
            assertFalse(SauvegardeAuto.surLeTelephone(Uri.parse("content://$enLigne/document/x")))
    }

    // ----- le téléphone lui-même -----

    @Test fun `plus de place pour le noter`() {
        val adresse = activer()
        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027")); auCalme()
        val obstacle = File(dossier, "sauvegarde.json.neuf").apply { mkdirs() }
        assertFalse(auto.mettreAJour())
        assertEquals(Rangement.IMPOSSIBLE, auto.ranger(FauxRangement.fichier("autre.html"), preparee(), false)); assertEquals(adresse, etat.adresse)
        obstacle.delete()
        assertTrue(auto.mettreAJour()); assertEquals(4, surLOrdinateur().size)
        relancer(); assertTrue(etat.aJour)
    }

    @Test fun `un suivi abime vaut aucune sauvegarde`() {
        activer()
        File(dossier, "sauvegarde.json").writeText("{\"adresse\":")
        relancer(); auCalme()
        assertNull(auto.etat.value); assertEquals(3, coffre.fiches.size)
        activer("autre.html"); assertNotNull(auto.etat.value); assertEquals(3, surLOrdinateur("autre.html").size)
    }

    /** Un service en ligne peut attendre des minutes : la personne, non. */
    @Test fun `ce qui attend le reseau lache prise`() {
        val adresse = activer()
        coffre.enregistrer(cle, null, mdp("Boutique Fictive", "Mimosa_2027")); auCalme()
        val arrive = java.util.concurrent.CountDownLatch(1); val repart = java.util.concurrent.CountDownLatch(1)
        FauxRangement.avantLEcriture = { FauxRangement.avantLEcriture = {}; arrive.countDown(); repart.await() }
        val enFond = kotlin.concurrent.thread { auto.mettreAJour() }
        arrive.await()
        val devant = java.util.concurrent.FutureTask { auto.ranger(adresse, preparee("un autre mot de passe"), false) }
        kotlin.concurrent.thread { devant.run() }
        Thread.sleep(200); repart.countDown() // le réseau revient, mais l'écriture en fond a déjà renoncé
        val debut = System.nanoTime()
        assertEquals(Rangement.FAIT, devant.get()); enFond.join()
        assertTrue("sans attendre les relectures", (System.nanoTime() - debut) / 1_000_000 < 3_000)
        assertEquals(4, surLOrdinateur(motDePasse = "un autre mot de passe").size); assertNull(etat.panne)
        assertNotEquals(0L, etat.quand)
    }

    private companion object {
        const val QUESTION = UnePage.QUESTION
        const val REPONSE = UnePage.REPONSE
        const val MDP = UnePage.MOT_DE_PASSE
    }
}

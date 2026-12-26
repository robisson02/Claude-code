// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import kotlin.test.assertTrue

/**
 * Le français de tous les jours, tapé touche par touche sur le clavier entier : une phrase juste ressort telle quelle, et les
 * fautes les plus courantes sont réparées. La majuscule du début est affaire du clavier : elle ne compte pas ici.
 */
@RunWith(RobolectricTestRunner::class)
@Config(shadows = [ServiceBranche::class, AttenteSansLimite::class], qualifiers = BancClavier.TELEPHONE)
class FrappeCouranteTest {
    private fun verifier(cas: List<Pair<String, String>>) {
        val clavier = BancClavier(rapide = false)
        val echecs = cas.mapNotNull { (tape, voulu) ->
            clavier.moteur(true).viderHistorique()
            clavier.ouvrirChamp("")
            clavier.taper("$tape ")
            val ecrit = clavier.texte.trimEnd()
            if (ecrit.equals(voulu, ignoreCase = true)) null else "« $tape » → « $ecrit » (attendu « $voulu »)"
        }
        assertTrue(echecs.isEmpty(), "${echecs.size} échec(s) :\n" + echecs.joinToString("\n"))
    }

    @Test fun `une phrase juste ne change pas (1)`() = verifier(JUSTES.take(JUSTES.size / 2).map { it to it })

    @Test fun `une phrase juste ne change pas (2)`() = verifier(JUSTES.drop(JUSTES.size / 2).map { it to it })

    @Test fun `les fautes courantes se réparent`() = verifier(FAUTES)

    private companion object {
        val FAUTES = listOf(
            "je suis reel" to "je suis réel",
            "il aimerais venir" to "il aimerait venir",
            "ils mange bien" to "ils mangent bien",
            "il sont partis" to "ils sont partis",
            "nous somme là" to "nous sommes là",
            "je voudrait un café" to "je voudrais un café",
            "tu devrait venir" to "tu devrais venir",
            "je vais a la plage" to "je vais à la plage",
            "ca va bien" to "ça va bien",
            "bisous a plus." to "bisous à plus.",
            "des que tu peux" to "dès que tu peux",
            "fais attention a la route" to "fais attention à la route",
            "je suis a jeun" to "je suis à jeun",
            "c'est a moi" to "c'est à moi",
            "j'ai manger une pomme" to "j'ai mangé une pomme",
            "il faut mangé" to "il faut manger",
            "ils on faim" to "ils ont faim",
            "on a gagner" to "on a gagné",
            "sa va" to "ça va",
            "quelquun est là" to "quelqu'un est là",
            "aujourdhui il pleut" to "aujourd'hui il pleut",
            "etre fort" to "être fort",
            "meme pas" to "même pas",
            "tres bien" to "très bien",
            "voila c'est fait" to "voilà c'est fait",
            "jai faim" to "j'ai faim",
            "cest bon" to "c'est bon",
            "je suis alamaison" to "je suis à la maison",
            "derrrière toi" to "derrière toi",
            "la meillleure" to "la meilleure",
            "beaucoupe de monde" to "beaucoup de monde",
            "maintenent je sais" to "maintenant je sais",
            "vous manger quoi" to "vous mangez quoi",
            "je sais pas ou il est" to "je sais pas où il est",
            "elle est tres contente" to "elle est très contente",
            "il a etait malade" to "il a été malade",
            "on c'est vu hier" to "on s'est vu hier",
            "il c'est trompé" to "il s'est trompé",
            "ses pas grave" to "c'est pas grave",
            "je peut venir" to "je peux venir",
            "tu peut venir" to "tu peux venir",
            "il peux venir" to "il peut venir",
            "je veut dormir" to "je veux dormir",
            "les enfants joue dehors" to "les enfants jouent dehors",
            "desole pour hier" to "désolé pour hier",
            "a demain" to "à demain",
            "a bientot" to "à bientôt",
            "bonne journee" to "bonne journée",
            "il a oublier" to "il a oublié",
            "je vais allé" to "je vais aller",
            "elle a fini sont travail" to "elle a fini son travail",
            "ils son partis" to "ils sont partis",
            "on vas où" to "on va où",
            "tu fait quoi" to "tu fais quoi",
            "je fait rien" to "je fais rien",
            "merci beacoup" to "merci beaucoup",
            "a tout a l'heure" to "à tout à l'heure",
            "bein sûr" to "bien sûr",
            "je comprend pas" to "je comprends pas",
            "il comprends pas" to "il comprend pas",
            "tu as mange quoi" to "tu as mangé quoi",
            "on est arrives" to "on est arrivés",
            "mes voisins parle trop" to "mes voisins parlent trop",
            "Tom à mangé ici" to "Tom a mangé ici",
            "vous acheter du pain" to "vous achetez du pain",
            "il lui a parle hier" to "il lui a parlé hier",
            "je part demain" to "je pars demain",
            "avec sont frère" to "avec son frère",
        )

        val JUSTES = """
            Il a mangé une pomme.
            Je vais à Paris demain.
            Il y en a plus. Je dois en racheter.
            Y en a plus.
            J'en ai des que tu connais.
            Ils m'ont dit des trucs pas possibles.
            Elle est là.
            Tu veux du café ou du thé ?
            Où est le chat ?
            C'est sûr qu'il viendra.
            Il est sur la table.
            Ils ont faim.
            Nous mangeons ensemble.
            Il nous mange.
            Vous nous avez vus.
            Je vous aime.
            Lui et elle mangent.
            Ce que tu dis a du sens.
            Ce qu'il voulait a été fait.
            La porte a été fermée.
            Il y a du monde.
            Le chat a faim.
            Marie a un chien.
            J'ai été manger chez lui.
            Il peut être content.
            C'est ce que je veux.
            Il faut manger.
            Je dois partir.
            Elle s'est levée tôt.
            Ça va bien.
            Sa mère est partie.
            Ses parents sont là.
            Ces gens sont gentils.
            Il fait beau aujourd'hui.
            Je sais où il est.
            Tu manges ou tu dors ?
            Le jour où il est venu.
            Un jour ou l'autre.
            Je suis allé manger.
            Elle est allée acheter du pain.
            Il n'y a rien de prévu.
            Un sentiment de passé.
            Une étude de marché.
            Des vacances d'été.
            Il est passé hier.
            Je l'ai vu.
            On a gagné !
            Il a peur.
            Elle a raison.
            C'est à moi.
            Je pense à toi.
            Tu as vu ça ?
            Il semble fatigué.
            Les enfants jouent dehors.
            Je ne sais pas.
            Peut-être demain.
            Il était une fois.
            Bien sûr que oui.
            Je t'aime.
            Il se lave.
            Elle se lève.
            Qu'est-ce que tu fais ?
            Je suis sûr de moi.
            La forêt est belle.
            C'est la vie.
            Je la vois.
            Mets-la là.
            Par là.
            Ce jour-là.
            Celui-là.
            Tu invites qui ?
            Il voila son visage.
            On est bien.
            Et il mange.
            Paul et elle mangent.
            Je mange et elle dort.
            A priori non.
            Il a mal au dos.
            Il a à faire.
            J'ai du travail à faire.
            Le vent a tourné.
            Tout le monde a compris.
            Ça me plaît.
            Il a acheté une voiture.
            Je voudrais un café.
            Elle aime danser.
            Il est tard.
            C'est trop bien !
            Vous êtes sûrs ?
            On se voit demain ?
            Elles sont parties.
            Je me demande où tu vas.
            Il ne le sait pas.
            Tu ne me l'as pas dit.
            Il en a marre.
            Qui a fait ça ?
            Ma sœur a un chat.
            Il a mangé et bu.
            L'été est chaud.
            Il a été malade.
            Un employé de bureau.
            Le passé est passé.
            Il faut le dire.
            Je préfère rester.
            Va chercher le pain.
            Il est venu me voir.
            Cela fait du bien.
            La cote de popularité.
            La côte est belle.
            Il a l'air content.
            Je n'ai pas le temps.
            Je lui ai dit hier.
            Il est né en 1982 à Lyon.
            Elle est chez elle à Lyon.
            A priori oui.
            Ce fut une belle soirée.
            Mon vrai problème est là.
            Les locuteurs du français.
            J'ai acheté des chouquettes.
            Regarde le tuto.
            La clim est en panne.
            Dsl je suis en retard.
            Tkt je gère.
            Tu captes ?
            Louis II était roi.
            Le 1er mai.
            Il pèse 10 kg.
            À 8 h demain.
            On se voit à 14h30.
            Il serait content.
            Vous aimeriez venir ?
            Nous aurions pu.
            Ils seraient venus.
            Comment vous aider ?
            Je viens vous aider.
            J'arrive dans 5 min.
            La 2e fois.
            Ouiii c'est bon.
            Mdrrr trop drôle.
            Hahaha non.
            Il y a longtemps.
            Où vous trouver ?
            Elle a été opérée.
            C'est Marie.
            J'ai vu Marie hier.
            Des rendez-vous.
            Le week-end prochain.
            Ok à plus.
            Bsr à tous.
            Elle les a vues.
            Ça a marché.
            Ça y est.
            J'y suis.
            T'es où ?
            T'as vu ?
            J'suis là.
            Y'a quelqu'un ?
            Il faut qu'on parle.
            Je te l'avais dit.
            On y va ?
            Vas-y.
            Y a-t-il du pain ?
            Peut-il venir ?
            Qu'en penses-tu ?
            Quand viens-tu ?
            Le SMIC augmente.
            L'IA progresse.
            Il est 3 fois plus grand.
            Je t'envoie ça ce soir.
            T'inquiète pas.
            C'est top merci.
            Bonne année à tous !
            Je suis au boulot.
            Tu fais quoi ce soir ?
            J'en ai marre.
            Le devis est signé.
            Le chantier avance bien.
            On a posé le carrelage.
            Le plombier passe demain matin.
            J'ai reçu la facture.
            Il manque deux sacs d'enduit.
            Le bébé a bien dormi.
            Elle a bu 90 ml.
            Il a pris son biberon.
            Les couches sont dans le sac.
            On joue contre qui dimanche ?
            L'entraînement est annulé.
            Merci pour ton message.
            Je te rappelle plus tard.
            On mange à quelle heure ?
            Prends du lait en rentrant.
            J'ai oublié mes clés.
            Tu peux venir me chercher ?
            Le rendez-vous est à 15 h.
            Bonjour, je vous contacte pour un devis.
            Cordialement.
            Bien à vous.
            Je reste à votre disposition.
            Pourriez-vous me confirmer ?
            Je vous remercie par avance.
        """.trimIndent().lines()
    }
}

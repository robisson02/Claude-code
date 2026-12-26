// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin.coffre

import kotlin.test.Test
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class SecretsRecentsTest {
    private val secrets = SecretsRecents()

    @Test fun `un mot de passe est reconnu partout, un simple mot seulement quand il est seul`() {
        assertTrue(secrets.noter("Zubrec-42"))
        assertTrue(secrets.noter("soleil"))
        assertTrue(secrets.presentDans("mot de passe : Zubrec-42, voilà"))
        assertTrue(secrets.presentDans("soleil"))
        assertFalse(secrets.presentDans("un beau soleil"), "le message reste corrigé")
        assertFalse(secrets.presentDans("Zubrec-4"))
    }

    @Test fun `un nombre ou un mot trop court n'est pas retenu`() {
        for (valeur in listOf("271828", "4242 4242 4242 4242", "ab1")) assertFalse(secrets.noter(valeur), valeur)
        assertFalse(secrets.connaitUnSecret)
    }

    @Test fun `seuls les seize derniers sont retenus`() {
        for (i in 10..27) secrets.noter("secret-$i")
        assertFalse(secrets.presentDans("secret-11"))
        assertTrue(secrets.presentDans("secret-12"))
    }
}

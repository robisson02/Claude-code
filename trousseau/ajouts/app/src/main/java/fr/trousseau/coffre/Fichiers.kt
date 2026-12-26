// SPDX-License-Identifier: GPL-3.0-only
//
// Lire et écrire les deux fichiers du coffre, coffre.json et cle.bin, sans jamais se tromper sur leur état.

package fr.trousseau.coffre

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.nio.channels.FileChannel
import java.nio.file.Files
import java.nio.file.NoSuchFileException
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.nio.file.StandardCopyOption.REPLACE_EXISTING
import java.nio.file.StandardOpenOption.READ

/** null si le fichier n'existe pas. S'il existe mais ne s'ouvre pas, c'est une erreur : jamais un coffre vide ni une clé perdue. */
internal fun lireSIlExiste(fichier: File): ByteArray? =
    try { Files.readAllBytes(fichier.toPath()) } catch (e: NoSuchFileException) { null }

/**
 * D'un bloc : après une coupure à n'importe quel moment, on retrouve soit l'ancien fichier entier, soit le nouveau.
 * Lève une IOException si le nouveau n'est pas à sa place (android.util.AtomicFile, lui, le note au journal et continue).
 */
internal fun ecrireDUnBloc(fichier: File, octets: ByteArray) {
    val dossier = fichier.parentFile!!.apply { mkdirs() }
    val neuf = File(fichier.path + ".neuf")
    FileOutputStream(neuf).use { it.write(octets); it.fd.sync() }
    Files.move(neuf.toPath(), fichier.toPath(), ATOMIC_MOVE, REPLACE_EXISTING)
    try {
        FileChannel.open(dossier.toPath(), READ).use { it.force(true) } // le changement de nom aussi doit survivre à une coupure
    } catch (e: IOException) {
        // le fichier est à sa place : ce n'est pas un échec (SQLite fait de même)
    }
}

/** Efface ces octets en clair dès qu'ils ont servi, même en cas d'erreur. */
internal inline fun <T> ByteArray.puisEffacer(quoi: (ByteArray) -> T): T = try { quoi(this) } finally { fill(0) }

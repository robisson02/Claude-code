// SPDX-License-Identifier: GPL-3.0-only
package helium314.keyboard.latin

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import androidx.test.core.app.ApplicationProvider
import helium314.keyboard.latin.database.ClipboardDao
import helium314.keyboard.latin.database.Database
import org.junit.After
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.util.ReflectionHelpers
import java.io.File
import kotlin.test.assertTrue

/** La sauvegarde des réglages du clavier est un fichier que l'on peut recevoir de n'importe qui. */
@RunWith(RobolectricTestRunner::class)
class BaseRestaureeTest {
    private val app = ApplicationProvider.getApplicationContext<Context>()

    @Before @After fun baseNeuve() {
        ReflectionHelpers.setStaticField(ClipboardDao::class.java, "instance", null)
        ReflectionHelpers.setStaticField(Database::class.java, "instance", null)
    }

    @Test fun `une copie qui designe un fichier du coffre ne le fait pas effacer`() {
        val coffre = File(app.noBackupFilesDir, "coffre/fiches.json").apply { parentFile!!.mkdirs(); writeText("les fiches") }
        val dao = ClipboardDao.getInstance(app)!!
        val chemin = coffre.relativeTo(ClipboardDao.clipFilesDir).path
        assertTrue(File(ClipboardDao.clipFilesDir, chemin).isFile, chemin)
        val recue = app.getDatabasePath("heliboard.db_restored")
        SQLiteDatabase.openOrCreateDatabase(recue, null).use {
            it.execSQL("CREATE TABLE CLIPBOARD (ID INTEGER PRIMARY KEY, TIMESTAMP INTEGER NOT NULL, PINNED TINYINT NOT NULL, TEXT TEXT, FILE TEXT, MIME_TYPE TEXT)")
            it.execSQL("CREATE TABLE GESTURE_DATA (ID INTEGER PRIMARY KEY, TIMESTAMP INTEGER, WORD TEXT, EXPORTED TINYINT, SOURCE_ACTIVE TINYINT, DATA TEXT)")
            it.execSQL("INSERT INTO CLIPBOARD VALUES (1, 1, 0, 'photo', ?, 'image/png')", arrayOf(chemin))
            it.version = 3
        }
        Database.copyFromDb(recue, app)
        assertTrue(dao.count() == 1)
        dao.clearNonPinned() // « Tout effacer », ou une heure plus tard
        assertTrue(coffre.isFile, "le coffre est toujours là")
    }
}

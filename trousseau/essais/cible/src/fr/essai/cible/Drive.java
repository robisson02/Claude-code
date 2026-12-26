package fr.essai.cible;

import static java.nio.charset.StandardCharsets.UTF_8;

import android.database.Cursor;
import android.database.MatrixCursor;
import android.os.CancellationSignal;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.provider.DocumentsContract.Document;
import android.provider.DocumentsContract.Root;
import android.provider.DocumentsProvider;
import android.util.Log;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.Arrays;

/**
 * Un Google Drive de rechange : les téléphones simulés n'ont pas le vrai. Même adresse, même racine « Drive » où l'on ne range
 * rien sans entrer dans « Mon Drive », et les fichiers restent quand Trousseau est désinstallé. Comme le vrai, il finit d'écrire
 * après avoir rendu la main, et garde toutes les versions : files/drive/<fichier>/1, 2, 3… Le pilote les lit là ; tant qu'il y
 * pose un fichier « panne », plus rien ne répond, comme sans réseau.
 */
public class Drive extends DocumentsProvider {
    private static final String RACINE = "acc=1;doc=racine", MON_DRIVE = "acc=1;doc=mon-drive", FICHIER = "acc=1;doc=encoded=";
    private static final String[] D_UNE_RACINE = {Root.COLUMN_ROOT_ID, Root.COLUMN_DOCUMENT_ID, Root.COLUMN_TITLE, Root.COLUMN_SUMMARY,
            Root.COLUMN_FLAGS, Root.COLUMN_ICON};
    private static final String[] D_UN_DOCUMENT = {Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE,
            Document.COLUMN_FLAGS, Document.COLUMN_SIZE, Document.COLUMN_LAST_MODIFIED};

    private File dossier;

    @Override
    public boolean onCreate() {
        dossier = new File(getContext().getFilesDir(), "drive");
        return dossier.isDirectory() || dossier.mkdirs();
    }

    @Override
    public Cursor queryRoots(String[] colonnes) {
        MatrixCursor c = new MatrixCursor(colonnes != null ? colonnes : D_UNE_RACINE);
        c.newRow().add(Root.COLUMN_ROOT_ID, "acc=1").add(Root.COLUMN_DOCUMENT_ID, RACINE).add(Root.COLUMN_TITLE, "Drive")
                .add(Root.COLUMN_SUMMARY, "essai@example.org").add(Root.COLUMN_FLAGS, Root.FLAG_SUPPORTS_CREATE)
                .add(Root.COLUMN_ICON, android.R.drawable.ic_menu_upload);
        return c;
    }

    @Override
    public Cursor queryDocument(String id, String[] colonnes) throws FileNotFoundException {
        MatrixCursor c = new MatrixCursor(colonnes != null ? colonnes : D_UN_DOCUMENT);
        decrire(c, id);
        return c;
    }

    @Override
    public Cursor queryChildDocuments(String parent, String[] colonnes, String ordre) throws FileNotFoundException {
        MatrixCursor c = new MatrixCursor(colonnes != null ? colonnes : D_UN_DOCUMENT);
        if (parent.equals(RACINE)) decrire(c, MON_DRIVE);
        else for (File f : fichiers()) decrire(c, FICHIER + f.getName());
        return c;
    }

    private void decrire(MatrixCursor c, String id) throws FileNotFoundException {
        MatrixCursor.RowBuilder ligne = c.newRow().add(Document.COLUMN_DOCUMENT_ID, id);
        if (!id.startsWith(FICHIER)) {
            ligne.add(Document.COLUMN_DISPLAY_NAME, id.equals(RACINE) ? "Drive" : "Mon Drive").add(Document.COLUMN_MIME_TYPE, Document.MIME_TYPE_DIR)
                    .add(Document.COLUMN_FLAGS, id.equals(MON_DRIVE) ? Document.FLAG_DIR_SUPPORTS_CREATE : 0);
            return;
        }
        File derniere = version(id, 0);
        ligne.add(Document.COLUMN_DISPLAY_NAME, lire(new File(du(id), "nom"))).add(Document.COLUMN_MIME_TYPE, lire(new File(du(id), "type")))
                .add(Document.COLUMN_FLAGS, Document.FLAG_SUPPORTS_WRITE | Document.FLAG_SUPPORTS_DELETE)
                .add(Document.COLUMN_SIZE, derniere.length()).add(Document.COLUMN_LAST_MODIFIED, derniere.lastModified());
    }

    @Override
    public String createDocument(String parent, String type, String nom) throws FileNotFoundException {
        repondre();
        File f = new File(dossier, String.valueOf(fichiers().length + 1));
        if (!parent.equals(MON_DRIVE) || !f.mkdir()) throw new FileNotFoundException(parent);
        ecrire(new File(f, "nom"), nom);
        ecrire(new File(f, "type"), type);
        ecrire(new File(f, "0"), ""); // tout juste créé, il est vide
        return FICHIER + f.getName();
    }

    @Override
    public void deleteDocument(String id) throws FileNotFoundException {
        repondre();
        File f = du(id);
        for (File v : f.listFiles()) v.delete();
        f.delete();
    }

    @Override
    public ParcelFileDescriptor openDocument(String id, String mode, CancellationSignal signal) throws FileNotFoundException {
        repondre();
        try {
            if (!mode.contains("w")) return ParcelFileDescriptor.open(version(id, 0), ParcelFileDescriptor.MODE_READ_ONLY);
            ParcelFileDescriptor[] tuyau = ParcelFileDescriptor.createReliablePipe();
            new Thread(() -> recevoir(tuyau[0], id)).start();
            return tuyau[1];
        } catch (IOException e) {
            throw new FileNotFoundException(e.toString());
        }
    }

    /** Une version de plus, seulement si tout est arrivé. */
    private void recevoir(ParcelFileDescriptor tuyau, String id) {
        try (InputStream flux = new ParcelFileDescriptor.AutoCloseInputStream(tuyau)) {
            File arrive = File.createTempFile("arrive", null, getContext().getCacheDir());
            Files.copy(flux, arrive.toPath(), StandardCopyOption.REPLACE_EXISTING);
            tuyau.checkError();
            SystemClock.sleep(700); // le vrai aussi rend un moment l'ancien contenu
            Files.move(arrive.toPath(), version(id, 1).toPath());
        } catch (IOException e) {
            Log.w("DRIVE", "envoi perdu", e);
        }
    }

    private void repondre() throws FileNotFoundException {
        if (new File(dossier, "panne").exists()) throw new FileNotFoundException("hors ligne");
    }

    private File[] fichiers() {
        File[] f = dossier.listFiles(File::isDirectory);
        Arrays.sort(f);
        return f;
    }

    private File du(String id) throws FileNotFoundException {
        File f = new File(dossier, id.substring(FICHIER.length()));
        if (!f.isDirectory()) throw new FileNotFoundException(id);
        return f;
    }

    /** [plus] : 0 pour la dernière version, 1 pour la suivante. */
    private File version(String id, int plus) throws FileNotFoundException {
        String[] versions = du(id).list((d, nom) -> nom.matches("\\d+"));
        return new File(du(id), String.valueOf(Arrays.stream(versions).mapToInt(Integer::parseInt).max().getAsInt() + plus));
    }

    // Pas readString ni writeString : Android 14 ne les a pas.
    private static String lire(File f) throws FileNotFoundException {
        try { return new String(Files.readAllBytes(f.toPath()), UTF_8); } catch (IOException e) { throw new FileNotFoundException(e.toString()); }
    }

    private static void ecrire(File f, String texte) throws FileNotFoundException {
        try { Files.write(f.toPath(), texte.getBytes(UTF_8)); } catch (IOException e) { throw new FileNotFoundException(e.toString()); }
    }
}

package fr.essai.faux;

import android.content.Context;
import android.net.Uri;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import android.util.Log;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.SecureRandom;
import java.text.Normalizer;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Le coffre : une liste JSON, noms en clair, secrets chiffrés par la clé du coffre. Celle-ci est rangée scellée par une clé
 * du téléphone, qui exige l'empreinte ou le code : une empreinte ouvre donc tout, le temps d'une action.
 */
final class Reserve {
    private static final String CLE_DU_TELEPHONE = "faux-coffre";
    private static final int TOURS = 10_000;

    static JSONArray lire(Context c) {
        try {
            Path f = fichier(c, "coffre.json");
            return Files.exists(f) ? new JSONArray(new String(Files.readAllBytes(f), StandardCharsets.UTF_8)) : new JSONArray();
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    /** Remplace la fiche de même « id », ou l'ajoute. Sans « visible » : la supprime. */
    static void ranger(Context c, JSONObject fiche) throws Exception {
        JSONArray avant = lire(c), apres = new JSONArray();
        for (int i = 0; i < avant.length(); i++)
            if (avant.getJSONObject(i).getLong("id") != fiche.getLong("id")) apres.put(avant.get(i));
        if (fiche.has("visible")) apres.put(fiche);
        Files.write(fichier(c, "coffre.json"), apres.toString().getBytes(StandardCharsets.UTF_8));
        if (suivie(c)) new Thread(() -> {
            try { ecrire(c); } catch (Exception e) { Log.e("FAUX", "la sauvegarde ne suit pas", e); }
        }).start();
    }

    private static Path fichier(Context c, String nom) { return c.getFilesDir().toPath().resolve(nom); }

    /** Ce que l'empreinte doit débloquer. */
    static Cipher serrure(Context c) throws Exception {
        KeyStore k = KeyStore.getInstance("AndroidKeyStore");
        k.load(null);
        if (!k.containsAlias(CLE_DU_TELEPHONE)) {
            KeyGenerator g = KeyGenerator.getInstance("AES", "AndroidKeyStore");
            g.init(new KeyGenParameterSpec.Builder(CLE_DU_TELEPHONE, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setUserAuthenticationRequired(true)
                    .setUserAuthenticationParameters(0,
                            KeyProperties.AUTH_BIOMETRIC_STRONG | KeyProperties.AUTH_DEVICE_CREDENTIAL)
                    .build());
            g.generateKey();
        }
        SecretKey cle = (SecretKey) k.getKey(CLE_DU_TELEPHONE, null);
        Cipher m = Cipher.getInstance("AES/GCM/NoPadding");
        if (Files.exists(fichier(c, "cle"))) m.init(Cipher.DECRYPT_MODE, cle, new GCMParameterSpec(128, Files.readAllBytes(fichier(c, "cle")), 0, 12));
        else m.init(Cipher.ENCRYPT_MODE, cle);
        return m;
    }

    /** La clé du coffre, une fois la serrure débloquée. La première fois, on la fabrique. */
    static byte[] cle(Context c, Cipher serrure) throws Exception {
        Path f = fichier(c, "cle");
        if (Files.exists(f)) return serrure.doFinal(Files.readAllBytes(f), 12, 48);
        byte[] cle = hasard(32);
        Files.write(f, ByteBuffer.allocate(60).put(serrure.getIV()).put(serrure.doFinal(cle)).array());
        return cle;
    }

    static void sceller(JSONObject fiche, JSONObject secrets, byte[] cle) throws Exception { fiche.put("scelle", chiffrer(secrets, cle)); }

    static JSONObject ouvrir(JSONObject fiche, byte[] cle) throws Exception { return dechiffrer(fiche.getString("scelle"), cle); }

    // ----- la sauvegarde : le même principe que Trousseau, sans la page -----

    /** Ce qui ferme une sauvegarde. « cle », celle du fichier, reste ici : elle sert à le refaire sans empreinte. */
    static JSONObject poser(byte[] cleDuCoffre, String question, String reponse, String motDePasse) throws Exception {
        String sel = Base64.encodeToString(hasard(16), Base64.NO_WRAP), cle = Base64.encodeToString(hasard(32), Base64.NO_WRAP);
        JSONObject cles = new JSONObject().put("coffre", Base64.encodeToString(cleDuCoffre, Base64.NO_WRAP)).put("fichier", cle);
        return new JSONObject().put("question", question).put("salt", sel).put("cles", chiffrer(cles, derivee(reponse, motDePasse, sel))).put("cle", cle);
    }

    static void suivre(Context c, Uri fichier, JSONObject serrure) throws Exception {
        Files.write(fichier(c, "sauvegarde.json"), serrure.put("adresse", fichier.toString()).toString().getBytes(StandardCharsets.UTF_8));
        ecrire(c);
    }

    static boolean suivie(Context c) { return Files.exists(fichier(c, "sauvegarde.json")); }

    private static synchronized void ecrire(Context c) throws Exception {
        JSONObject s = new JSONObject(new String(Files.readAllBytes(fichier(c, "sauvegarde.json")), StandardCharsets.UTF_8));
        JSONObject contenu = new JSONObject().put("fiches", lire(c));
        byte[] cle = Base64.decode((String) s.remove("cle"), 0);
        Uri adresse = Uri.parse((String) s.remove("adresse"));
        s.put("format", "trousseau-page").put("contenu", Clavier.defaut().equals("clair") ? contenu.toString() : chiffrer(contenu, cle));
        try (OutputStream o = c.getContentResolver().openOutputStream(adresse, "wt")) { o.write(s.toString().getBytes(StandardCharsets.UTF_8)); }
    }

    /** Lève une exception si la réponse ou le mot de passe n'est pas le bon. */
    static JSONArray relire(JSONObject s, String reponse, String motDePasse) throws Exception {
        JSONObject cles = dechiffrer(s.getString("cles"), derivee(reponse, motDePasse, s.getString("salt")));
        JSONArray t = dechiffrer(s.getString("contenu"), Base64.decode(cles.getString("fichier"), 0)).getJSONArray("fiches");
        for (int i = 0; i < t.length(); i++) {
            JSONObject f = t.getJSONObject(i);
            if (f.has("scelle")) f.put("clair", ouvrir(f, Base64.decode(cles.getString("coffre"), 0))).remove("scelle");
        }
        return t;
    }

    private static byte[] derivee(String reponse, String motDePasse, String sel) throws Exception {
        return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                .generateSecret(new PBEKeySpec((net(reponse) + "\n" + net(motDePasse)).toCharArray(), Base64.decode(sel, 0), TOURS, 256)).getEncoded();
    }

    /** « Mamie Cœur » et « mamie coeur » sont la même réponse. */
    private static String net(String texte) {
        return Normalizer.normalize(texte, Normalizer.Form.NFKD).toLowerCase().replace("œ", "oe").replace("°", "o").replaceAll("[^\\p{L}\\p{N}]+", "");
    }

    private static String chiffrer(JSONObject o, byte[] cle) throws Exception {
        Cipher m = Cipher.getInstance("AES/GCM/NoPadding");
        m.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(cle, "AES"));
        byte[] ct = m.doFinal(o.toString().getBytes(StandardCharsets.UTF_8));
        return Base64.encodeToString(ByteBuffer.allocate(12 + ct.length).put(m.getIV()).put(ct).array(), Base64.NO_WRAP);
    }

    private static JSONObject dechiffrer(String s, byte[] cle) throws Exception {
        byte[] b = Base64.decode(s, 0);
        Cipher m = Cipher.getInstance("AES/GCM/NoPadding");
        m.init(Cipher.DECRYPT_MODE, new SecretKeySpec(cle, "AES"), new GCMParameterSpec(128, b, 0, 12));
        try {
            return new JSONObject(new String(m.doFinal(b, 12, b.length - 12), StandardCharsets.UTF_8));
        } catch (JSONException e) {
            throw new IllegalStateException("contenu illisible"); // sans l'exception d'origine, qui cite le texte
        }
    }

    private static byte[] hasard(int n) {
        byte[] b = new byte[n];
        new SecureRandom().nextBytes(b);
        return b;
    }
}

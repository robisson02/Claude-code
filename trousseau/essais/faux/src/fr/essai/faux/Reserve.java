package fr.essai.faux;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.SecureRandom;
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

    // ----- la sauvegarde : le même format que Trousseau, le contenu mis à part -----

    static String sauvegarder(Context c, byte[] cle, String phrase) throws Exception {
        JSONArray t = lire(c);
        for (int i = 0; i < t.length(); i++) {
            JSONObject f = t.getJSONObject(i);
            if (f.has("scelle")) f.put("clair", ouvrir(f, cle)).remove("scelle");
        }
        String sel = Base64.encodeToString(hasard(16), Base64.NO_WRAP);
        JSONObject contenu = new JSONObject().put("fiches", t);
        return new JSONObject().put("format", "trousseau").put("v", 1).put("salt", sel)
                .put("ct", Clavier.defaut().equals("clair") ? contenu.toString() : chiffrer(contenu, deLaPhrase(phrase, sel))).toString();
    }

    /** Lève une exception si la phrase n'est pas la bonne. */
    static JSONArray relire(String sauvegarde, String phrase) throws Exception {
        JSONObject s = new JSONObject(sauvegarde);
        return dechiffrer(s.getString("ct"), deLaPhrase(phrase, s.getString("salt"))).getJSONArray("fiches");
    }

    private static byte[] deLaPhrase(String phrase, String sel) throws Exception {
        return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                .generateSecret(new PBEKeySpec(phrase.toCharArray(), Base64.decode(sel, 0), TOURS, 256)).getEncoded();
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

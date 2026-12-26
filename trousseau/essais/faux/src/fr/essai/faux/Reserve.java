package fr.essai.faux;

import android.content.Context;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import org.json.JSONArray;
import org.json.JSONObject;

/** Le coffre : une liste JSON, noms en clair, secrets chiffrés par une clé qui exige l'empreinte ou le code. */
final class Reserve {
    private static final String CLE = "faux-coffre";

    static JSONArray lire(Context c) {
        try {
            Path f = c.getFilesDir().toPath().resolve("coffre.json");
            return Files.exists(f) ? new JSONArray(new String(Files.readAllBytes(f), StandardCharsets.UTF_8)) : new JSONArray();
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    static void ajouter(Context c, JSONObject fiche) throws Exception {
        JSONArray t = lire(c);
        t.put(fiche);
        Files.write(c.getFilesDir().toPath().resolve("coffre.json"), t.toString().getBytes(StandardCharsets.UTF_8));
    }

    private static SecretKey cle() throws Exception {
        KeyStore k = KeyStore.getInstance("AndroidKeyStore");
        k.load(null);
        if (!k.containsAlias(CLE)) {
            KeyGenerator g = KeyGenerator.getInstance("AES", "AndroidKeyStore");
            g.init(new KeyGenParameterSpec.Builder(CLE, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setUserAuthenticationRequired(true)
                    .setUserAuthenticationParameters(0,
                            KeyProperties.AUTH_BIOMETRIC_STRONG | KeyProperties.AUTH_DEVICE_CREDENTIAL)
                    .build());
            g.generateKey();
        }
        return (SecretKey) k.getKey(CLE, null);
    }

    static Cipher pourChiffrer() throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.ENCRYPT_MODE, cle());
        return c;
    }

    static Cipher pourDechiffrer(JSONObject fiche) throws Exception {
        Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
        c.init(Cipher.DECRYPT_MODE, cle(), new GCMParameterSpec(128, Base64.decode(fiche.getString("iv"), 0)));
        return c;
    }

    static void sceller(JSONObject fiche, JSONObject secrets, Cipher c) throws Exception {
        fiche.put("iv", Base64.encodeToString(c.getIV(), Base64.NO_WRAP));
        fiche.put("scelle", Base64.encodeToString(c.doFinal(secrets.toString().getBytes(StandardCharsets.UTF_8)), Base64.NO_WRAP));
    }

    static JSONObject ouvrir(JSONObject fiche, Cipher c) throws Exception {
        return new JSONObject(new String(c.doFinal(Base64.decode(fiche.getString("scelle"), 0)), StandardCharsets.UTF_8));
    }
}

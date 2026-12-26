package fr.essai.faux;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.hardware.biometrics.BiometricManager.Authenticators;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.util.Log;
import javax.crypto.Cipher;

/** Écran transparent qui ne montre que la demande d'empreinte du système. */
public class Empreinte extends Activity {
    interface Suite { void avec(Cipher c) throws Exception; }
    private static Cipher cipher;
    private static Suite suite;
    private static Runnable sinon;
    private static String titre;

    static void demander(Context c, String titre, Cipher cipher, Suite suite, Runnable sinon) {
        Empreinte.titre = titre; Empreinte.cipher = cipher; Empreinte.suite = suite; Empreinte.sinon = sinon;
        c.startActivity(new Intent(c, Empreinte.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_NO_ANIMATION | Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS));
    }

    private boolean montree;

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        if (cipher == null) finish();
    }

    /** Pas avant d'être vraiment à l'écran : Android referme aussitôt une demande dont l'appli n'est pas encore devant. */
    @Override
    public void onWindowFocusChanged(boolean devant) {
        super.onWindowFocusChanged(devant);
        Log.i("FAUX", "Empreinte.devant " + devant);
        if (devant) montrer();
    }

    private void montrer() {
        if (montree || cipher == null || isFinishing()) return;
        montree = true;
        new BiometricPrompt.Builder(this).setTitle(titre)
                .setAllowedAuthenticators(Authenticators.BIOMETRIC_STRONG | Authenticators.DEVICE_CREDENTIAL)
                .setConfirmationRequired(false).build()
                .authenticate(new BiometricPrompt.CryptoObject(cipher), new CancellationSignal(), getMainExecutor(),
                        new BiometricPrompt.AuthenticationCallback() {
                            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                                Log.i("FAUX", "empreinte acceptée, type " + r.getAuthenticationType());
                                Suite s = suite;
                                oublier();
                                try { s.avec(r.getCryptoObject().getCipher()); } catch (Exception e) { Log.e("FAUX", "suite", e); }
                                fermer();
                            }
                            @Override public void onAuthenticationError(int code, CharSequence message) {
                                Log.i("FAUX", "empreinte refusée ou annulée : " + code + " " + message);
                                Runnable s = sinon;
                                oublier();
                                if (s != null) s.run();
                                fermer();
                            }
                        });
    }

    private static void oublier() { cipher = null; suite = null; sinon = null; }

    private void fermer() { finishAndRemoveTask(); overridePendingTransition(0, 0); }

    @Override protected void onResume() {
        super.onResume();
        Log.i("FAUX", "Empreinte.onResume");
        getWindow().getDecorView().postDelayed(this::montrer, 1500); // au cas où la fenêtre ne serait jamais annoncée
    }
    @Override protected void onPause() { super.onPause(); Log.i("FAUX", "Empreinte.onPause"); }
}

package fr.essai.cible;

import android.app.Activity;
import android.content.Intent;
import android.hardware.biometrics.BiometricManager.Authenticators;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Bundle;
import android.os.CancellationSignal;
import java.io.FileDescriptor;
import java.io.PrintWriter;

/** Montre une demande d'empreinte toute simple et en rend l'issue à dumpsys : attente, empreinte, code ou erreur N. */
public class Temoin extends Activity {
    private String issue;

    @Override protected void onCreate(Bundle etat) { super.onCreate(etat); demander(); }
    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); demander(); }

    private void demander() {
        issue = "attente";
        new BiometricPrompt.Builder(this).setTitle("Témoin")
                .setAllowedAuthenticators(Authenticators.BIOMETRIC_STRONG | Authenticators.DEVICE_CREDENTIAL).build()
                .authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) {
                        issue = r.getAuthenticationType() == BiometricPrompt.AUTHENTICATION_RESULT_TYPE_BIOMETRIC
                                ? "empreinte" : "code";
                    }
                    @Override public void onAuthenticationError(int code, CharSequence message) {
                        issue = "erreur " + code + " " + message;
                    }
                });
    }

    @Override
    public void dump(String prefixe, FileDescriptor fd, PrintWriter sortie, String[] args) {
        sortie.println("TEMOIN " + issue);
    }
}

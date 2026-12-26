package fr.essai.cible;

import android.content.BroadcastReceiver;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.os.PersistableBundle;

/** « am broadcast -n fr.essai.cible/.Copier --es texte … » : de quoi coller des accents, que « input text » ne sait pas taper. */
public class Copier extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent demande) {
        ClipData copie = ClipData.newPlainText("essai", demande.getStringExtra("texte"));
        PersistableBundle discret = new PersistableBundle();
        discret.putBoolean("com.android.systemui.SUPPRESS_CLIPBOARD_OVERLAY", true); // Android ne l'écoute que sur un téléphone simulé
        copie.getDescription().setExtras(discret);
        c.getSystemService(ClipboardManager.class).setPrimaryClip(copie);
    }
}

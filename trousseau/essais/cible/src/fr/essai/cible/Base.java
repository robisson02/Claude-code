package fr.essai.cible;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.graphics.Insets;
import android.os.Bundle;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.FileDescriptor;
import java.io.PrintWriter;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Commun aux deux écrans : la ligne d'écho en haut, et surtout l'état rendu à
 * « adb shell dumpsys activity fr.essai.cible » : une ligne « CIBLE {json} » avec la valeur, la place à l'écran et la
 * composition en cours de chaque champ. Le script n'a donc besoin ni d'une capture ni de l'accessibilité pour comparer.
 */
abstract class Base extends Activity {
    protected TextView echo;

    protected abstract View contenu();
    protected abstract JSONObject champs() throws JSONException;
    protected abstract void viser(Intent demande);

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        echo = new TextView(this);
        echo.setId(R.id.echo);
        echo.setTextSize(11);
        LinearLayout page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.addView(echo);
        page.addView(contenu(), new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        // Android 15 dessine d'un bord à l'autre : on se pousse nous-mêmes hors des barres et du clavier.
        page.setOnApplyWindowInsetsListener((v, insets) -> {
            Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime()
                    | WindowInsets.Type.displayCutout());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        });
        getWindow().setDecorFitsSystemWindows(false);
        setContentView(page);
        viser(getIntent());
    }

    @Override
    protected void onNewIntent(Intent demande) {
        super.onNewIntent(demande);
        setIntent(demande);
        viser(demande);
    }

    @Override
    public void dump(String prefixe, FileDescriptor fd, PrintWriter sortie, String[] args) {
        try {
            JSONObject etat = new JSONObject().put("ecran", getClass().getSimpleName())
                    .put("premier_plan", hasWindowFocus())
                    .put("verrouille", getSystemService(KeyguardManager.class).isKeyguardLocked())
                    .put("champs", champs());
            WindowInsets insets = echo.getRootWindowInsets();
            if (insets != null) {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
                etat.put("clavier", insets.isVisible(WindowInsets.Type.ime())).put("haut", i.top)
                        .put("bas", echo.getRootView().getHeight() - i.bottom); // la partie de l'écran que rien ne couvre
            }
            if (hasWindowFocus()) { // le presse-papiers n'est lisible qu'au premier plan
                ClipData copie = getSystemService(ClipboardManager.class).getPrimaryClip();
                etat.put("presse_papiers", copie == null || copie.getItemCount() == 0 ? ""
                        : String.valueOf(copie.getItemAt(0).coerceToText(this)));
            }
            sortie.println("CIBLE " + etat);
        } catch (JSONException e) {
            sortie.println("CIBLE_ERREUR " + e);
        }
    }

    protected static JSONObject place(View v) throws JSONException {
        int[] xy = new int[2];
        v.getLocationOnScreen(xy);
        return new JSONObject().put("x", xy[0]).put("y", xy[1]).put("l", v.getWidth()).put("h", v.getHeight());
    }
}

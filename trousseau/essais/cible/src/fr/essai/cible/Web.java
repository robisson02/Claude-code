package fr.essai.cible;

import android.content.Intent;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.util.Iterator;
import org.json.JSONException;
import org.json.JSONObject;

/** Les mêmes champs dans une page web (assets/formulaire.html), affichée par le moteur de Chrome (WebView). */
public class Web extends Base {
    private WebView page;
    private volatile String etat = "{}";

    @Override
    protected View contenu() {
        page = new WebView(this);
        page.getSettings().setJavaScriptEnabled(true);
        page.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        page.addJavascriptInterface(new Object() {
            @JavascriptInterface public void etat(String json) { etat = json; }
        }, "appli");
        // Le moteur de page est un processus à part : s'il s'arrête (téléphone simulé très chargé), on recommence l'écran
        // au lieu d'être emporté avec lui.
        page.setWebViewClient(new WebViewClient() {
            @Override public boolean onRenderProcessGone(WebView vue, RenderProcessGoneDetail raison) {
                Log.w("CIBLE", "moteur de page arrêté (plantage : " + raison.didCrash() + "), écran recommencé");
                etat = "{}";
                ((ViewGroup) vue.getParent()).removeView(vue);
                vue.destroy();
                recreate();
                return true;
            }
        });
        page.loadUrl("file:///android_asset/formulaire.html");
        return page;
    }

    /** Une page n'ouvre le clavier que sur un vrai toucher : le script touche le champ d'après sa place (voir champs). */
    @Override
    protected void viser(Intent demande) {
        if (demande.getBooleanExtra("vider", false)) page.evaluateJavascript("window.vider && vider()", null);
    }

    @Override
    protected JSONObject champs() throws JSONException {
        JSONObject tous = new JSONObject(etat);
        int[] coin = new int[2];
        page.getLocationOnScreen(coin);
        for (Iterator<String> noms = tous.keys(); noms.hasNext(); ) {
            JSONObject c = tous.getJSONObject(noms.next());
            double e = c.getDouble("echelle"); // pixels CSS -> pixels de l'écran
            c.put("x", Math.round(coin[0] + c.getDouble("x") * e)).put("y", Math.round(coin[1] + c.getDouble("y") * e))
                    .put("l", Math.round(c.getDouble("l") * e)).put("h", Math.round(c.getDouble("h") * e));
        }
        return tous;
    }
}

package fr.essai.faux;

import android.app.KeyguardManager;
import android.graphics.Color;
import android.inputmethodservice.InputMethodService;
import android.os.Handler;
import android.os.Looper;
import android.text.InputType;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import org.json.JSONArray;
import org.json.JSONObject;

/** Clavier minimal : une bande avec la touche Coffre et des boutons, des lettres, et le panneau du coffre. */
public class Clavier extends InputMethodService {
    /** Défauts volontaires pour vérifier que le pilote les voit : « setprop debug.faux.defaut annule|presse|verrou ». */
    static String defaut() { return reglage("debug.faux.defaut"); }

    /** « setprop debug.faux.minute 360 » rallonge la minute, pour un téléphone simulé sans accélération. */
    private static long minute() {
        String s = reglage("debug.faux.minute");
        return s.isEmpty() ? 60_000 : Long.parseLong(s) * 1000;
    }

    private static String reglage(String nom) {
        try {
            return (String) Class.forName("android.os.SystemProperties").getMethod("get", String.class).invoke(null, nom);
        } catch (Exception e) { return ""; }
    }

    private LinearLayout bande, touches, panneau;
    private ScrollView cadrePanneau;
    private JSONObject ouverte;        // secrets de la dernière fiche ouverte, pour une minute
    private String aTaper, paquet;     // valeur en attente et champ qui l'a demandée
    private int champ;
    private final Handler minuterie = new Handler(Looper.getMainLooper());
    private final Runnable refermer = () -> { ouverte = null; remplirBande(); };
    private final Runnable saisir = this::saisir;

    @Override
    public View onCreateInputView() {
        Log.i("FAUX", "dictionnaire chargé en 0 ms"); // la phrase que le pilote attend du vrai correcteur
        LinearLayout tout = new LinearLayout(this);
        tout.setOrientation(LinearLayout.VERTICAL);
        tout.setBackgroundColor(Color.rgb(240, 234, 220));
        bande = new LinearLayout(this);
        bande.setId(R.id.bande);
        HorizontalScrollView h = new HorizontalScrollView(this);
        h.addView(bande);
        tout.addView(h, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(44)));
        touches = new LinearLayout(this);
        touches.setOrientation(LinearLayout.VERTICAL);
        for (String rang : new String[] {"1234567890", "azertyuiop", "qsdfghjklm", "wxcvbn.@", " <"}) {
            LinearLayout l = new LinearLayout(this);
            for (char c : rang.toCharArray()) {
                View t = bouton(c == ' ' ? "Espace" : c == '<' ? "Supprimer" : String.valueOf(c), v -> {
                    InputConnection ic = getCurrentInputConnection();
                    if (ic == null) return;
                    if (c == '<') ic.deleteSurroundingText(1, 0); else ic.commitText(String.valueOf(c), 1);
                });
                l.addView(t, new LinearLayout.LayoutParams(0, dp(44), 1));
            }
            touches.addView(l);
        }
        tout.addView(touches);
        panneau = new LinearLayout(this);
        panneau.setId(R.id.panneau);
        panneau.setOrientation(LinearLayout.VERTICAL);
        cadrePanneau = new ScrollView(this);
        cadrePanneau.addView(panneau);
        cadrePanneau.setVisibility(View.GONE);
        tout.addView(cadrePanneau, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(220)));
        return tout;
    }

    @Override
    public boolean onEvaluateFullscreenMode() { return false; }

    @Override
    public void onStartInput(EditorInfo info, boolean reprise) {
        super.onStartInput(info, reprise);
        Log.i("FAUX", "onStartInput " + info.packageName + " champ " + info.fieldId + " reprise " + reprise);
        minuterie.removeCallbacks(saisir);
        if (aTaper != null) minuterie.postDelayed(saisir, 100);
    }

    /**
     * Au retour de l'empreinte, Android 17 démarre le champ deux fois de suite : ce qui est écrit entre les deux se perd.
     * On attend donc que les démarrages cessent, et que l'appli réponde.
     */
    private void saisir() {
        EditorInfo info = getCurrentInputEditorInfo();
        InputConnection ic = getCurrentInputConnection();
        if (aTaper == null || info == null || !info.packageName.equals(paquet) || info.fieldId != champ) return;
        boolean repond = ic != null && ic.getTextBeforeCursor(1, 0) != null;
        Log.i("FAUX", "valeur à taper, le champ répond : " + repond);
        if (!repond) return;
        String v = aTaper;
        aTaper = null;
        ic.commitText(v, 1);
        if (!isInputViewShown()) requestShowSelf(0);
    }

    @Override
    public void onStartInputView(EditorInfo info, boolean reprise) {
        super.onStartInputView(info, reprise);
        Log.i("FAUX", "onStartInputView " + info.packageName + " champ " + info.fieldId);
        montrer(false);
        remplirBande();
    }

    @Override
    public void onFinishInputView(boolean fini) {
        super.onFinishInputView(fini);
        Log.i("FAUX", "onFinishInputView");
    }

    /** Le coffre ne se montre ni téléphone verrouillé, ni dans une fenêtre du système (saisie du code, réponse rapide). */
    private boolean coffreFerme() {
        return !defaut().equals("verrou") && (getSystemService(KeyguardManager.class).isKeyguardLocked()
                || getCurrentInputEditorInfo().packageName.equals("com.android.systemui"));
    }

    private void remplirBande() {
        bande.removeAllViews();
        if (coffreFerme()) return;
        TextView c = bouton("Coffre", v -> montrer(cadrePanneau.getVisibility() != View.VISIBLE));
        c.setId(R.id.touche_coffre);
        c.setContentDescription("Coffre");
        c.setText("🔑");
        bande.addView(c);
        EditorInfo info = getCurrentInputEditorInfo();
        int v = info.inputType & InputType.TYPE_MASK_VARIATION;
        if ((info.inputType & InputType.TYPE_MASK_CLASS) == InputType.TYPE_CLASS_TEXT
                && (v == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS || v == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS)) {
            JSONArray t = Reserve.lire(this);
            for (int i = 0; i < t.length(); i++) {
                JSONObject f = t.optJSONObject(i);
                if (f.optInt("genre") == 2) ajouterPuce(f.optString("visible"), f.optString("visible"));
            }
        }
        if (ouverte != null) {
            String[][] parts = {{"identifiant", "Identifiant"}, {"motdepasse", "Mot de passe"}, {"numero", "Numéro"},
                    {"expiration", "Expiration"}, {"cvc", "CVC"}, {"titulaire", "Titulaire"}};
            for (String[] p : parts) if (ouverte.has(p[0])) ajouterPuce(p[1], ouverte.optString(p[0]));
        }
    }

    private void ajouterPuce(String nom, String valeur) {
        bande.addView(bouton(nom, v -> getCurrentInputConnection().commitText(valeur, 1)));
    }

    private void montrer(boolean coffre) {
        cadrePanneau.setVisibility(coffre ? View.VISIBLE : View.GONE);
        touches.setVisibility(coffre ? View.GONE : View.VISIBLE);
        if (!coffre) return;
        panneau.removeAllViews();
        JSONArray t = Reserve.lire(this);
        for (int i = 0; i < t.length(); i++) {
            JSONObject f = t.optJSONObject(i);
            TextView v = bouton(f.optString("nom") + "\n" + f.optString("visible"), x -> choisir(f));
            v.setContentDescription(f.optString("nom"));
            panneau.addView(v);
        }
    }

    private void choisir(JSONObject f) {
        EditorInfo info = getCurrentInputEditorInfo();
        paquet = info.packageName;
        champ = info.fieldId;
        if (f.optInt("genre") == 2) { getCurrentInputConnection().commitText(f.optString("visible"), 1); montrer(false); return; }
        try {
            Empreinte.demander(this, "Remplir avec " + f.optString("nom"), Reserve.pourDechiffrer(f), cipher -> {
                ouverte = Reserve.ouvrir(f, cipher);
                minuterie.removeCallbacks(refermer); // la minute de la fiche précédente ne compte plus
                minuterie.postDelayed(refermer, minute());
                aTaper = ouverte.optString(ouverte.has("motdepasse") ? "motdepasse" : "numero");
                if (defaut().equals("presse")) getSystemService(android.content.ClipboardManager.class)
                        .setPrimaryClip(android.content.ClipData.newPlainText("", aTaper));
            }, defaut().equals("annule") ? () -> aTaper = "xxxx" : null);
        } catch (Exception e) {
            Log.e("FAUX", "choisir", e);
        }
    }

    private TextView bouton(String nom, View.OnClickListener action) {
        TextView v = new TextView(this);
        v.setText(nom);
        v.setTextSize(17);
        v.setTextColor(Color.BLACK);
        v.setGravity(android.view.Gravity.CENTER);
        v.setPadding(dp(8), dp(4), dp(8), dp(4));
        v.setMinHeight(dp(44));
        v.setOnClickListener(action);
        return v;
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
}

package fr.essai.faux;

import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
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

/** Clavier minimal : une bande (boutons du coffre, touche Coffre), des lettres, et le panneau du coffre à la place des lettres. */
public class Clavier extends InputMethodService {
    /** Défauts volontaires pour vérifier que le pilote les voit : « setprop debug.faux.defaut annule|presse|verrou|clair ». */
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
    private TextView coffre;
    private int genre;                 // la pastille choisie dans le panneau
    private JSONObject ouverte;        // secrets de la dernière fiche ouverte, pour une minute
    private String aTaper, paquet;     // valeur en attente et champ qui l'a demandée
    private int champ;
    private final Handler minuterie = new Handler(Looper.getMainLooper());
    private final Runnable refermer = () -> { ouverte = null; remplirBande(); };
    private final Runnable saisir = this::saisir;
    private final BroadcastReceiver ecranEteint = new BroadcastReceiver() {
        @Override
        public void onReceive(Context c, Intent i) { if (ouverte != null) refermer.run(); }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        registerReceiver(ecranEteint, new IntentFilter(Intent.ACTION_SCREEN_OFF));
    }

    @Override
    public void onDestroy() {
        unregisterReceiver(ecranEteint);
        super.onDestroy();
    }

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
        LinearLayout haut = new LinearLayout(this);
        haut.addView(h, new LinearLayout.LayoutParams(0, dp(44), 1));
        coffre = bouton("🔑", v -> { genre = attendu(); montrer(cadrePanneau.getVisibility() != View.VISIBLE); });
        coffre.setId(R.id.touche_coffre);
        coffre.setContentDescription("Coffre");
        haut.addView(coffre);
        tout.addView(haut);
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

    /** La catégorie qui convient au champ. */
    private int attendu() {
        if (champEmail()) return 2;
        return (getCurrentInputEditorInfo().inputType & InputType.TYPE_MASK_CLASS) == InputType.TYPE_CLASS_NUMBER ? 1 : 0;
    }

    private boolean champEmail() {
        int type = getCurrentInputEditorInfo().inputType, v = type & InputType.TYPE_MASK_VARIATION;
        return (type & InputType.TYPE_MASK_CLASS) == InputType.TYPE_CLASS_TEXT
                && (v == InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS || v == InputType.TYPE_TEXT_VARIATION_WEB_EMAIL_ADDRESS);
    }

    private boolean champMotDePasse() {
        int type = getCurrentInputEditorInfo().inputType, v = type & InputType.TYPE_MASK_VARIATION;
        return (type & InputType.TYPE_MASK_CLASS) == InputType.TYPE_CLASS_TEXT
                && (v == InputType.TYPE_TEXT_VARIATION_PASSWORD || v == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD);
    }

    /** Dans l'ordre : les pastilles du panneau, la fiche ouverte (puis les adresses), les noms à proposer, les adresses. */
    private void remplirBande() {
        bande.removeAllViews();
        EditorInfo info = getCurrentInputEditorInfo();
        boolean ferme = coffreFerme(), chezNous = info.packageName.equals(getPackageName());
        coffre.setVisibility(ferme || chezNous ? View.GONE : View.VISIBLE);
        if (ferme) return;
        if (cadrePanneau.getVisibility() == View.VISIBLE) {
            for (int g = 0; g < 3; g++) {
                int ce = g;
                TextView p = bouton(Accueil.PASTILLES[g], v -> { genre = ce; montrer(true); });
                if (g == genre) p.setContentDescription(Accueil.PASTILLES[g] + ", sélectionné");
                bande.addView(p);
            }
            return;
        }
        JSONArray t = Reserve.lire(this);
        if (ouverte != null && !chezNous) {
            String[][] parts = {{"identifiant", "Identifiant"}, {"motdepasse", "Mot de passe"}, {"numero", "Numéro"},
                    {"expiration", "Expire " + ouverte.optString("expiration")}, {"cvc", "CVC"}, {"titulaire", "Titulaire"}};
            for (String[] p : parts) if (ouverte.has(p[0])) ajouterPuce(p[1], ouverte.optString(p[0]));
            TextView croix = bouton("✕", v -> refermer.run());
            croix.setContentDescription("Refermer la fiche");
            bande.addView(croix);
        } else if (!chezNous && (champMotDePasse() || "Numéro de carte".contentEquals(String.valueOf(info.hintText)))) {
            for (int i = 0; i < t.length(); i++) {
                JSONObject f = t.optJSONObject(i);
                if (f.optInt("genre") == (champMotDePasse() ? 0 : 1)) bande.addView(bouton(f.optString("nom"), v -> choisir(f)));
            }
        }
        if (champEmail()) for (int i = 0; i < t.length(); i++) {
            JSONObject f = t.optJSONObject(i);
            if (f.optInt("genre") == 2) ajouterPuce(f.optString("visible"), f.optString("visible"));
        }
    }

    private void ajouterPuce(String nom, String valeur) {
        bande.addView(bouton(nom, v -> getCurrentInputConnection().commitText(valeur, 1)));
    }

    private void montrer(boolean ouvert) {
        cadrePanneau.setVisibility(ouvert ? View.VISIBLE : View.GONE);
        touches.setVisibility(ouvert ? View.GONE : View.VISIBLE);
        remplirBande();
        if (!ouvert) return;
        panneau.removeAllViews();
        JSONArray t = Reserve.lire(this);
        for (int i = 0; i < t.length(); i++) {
            JSONObject f = t.optJSONObject(i);
            if (f.optInt("genre") != genre) continue;
            TextView v = bouton(f.optString("nom") + "\n" + f.optString("visible"), x -> { montrer(false); choisir(f); });
            v.setContentDescription(f.optString("nom") + ", " + f.optString("visible"));
            panneau.addView(v);
        }
    }

    private void choisir(JSONObject f) {
        EditorInfo info = getCurrentInputEditorInfo();
        paquet = info.packageName;
        champ = info.fieldId;
        if (f.optInt("genre") == 2) { getCurrentInputConnection().commitText(f.optString("visible"), 1); return; }
        try {
            Empreinte.demander(this, "Remplir avec " + f.optString("nom"), Reserve.serrure(this), serrure -> {
                ouverte = Reserve.ouvrir(f, Reserve.cle(this, serrure));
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

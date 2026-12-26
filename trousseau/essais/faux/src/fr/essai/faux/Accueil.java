package fr.essai.faux;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.text.Editable;
import android.text.InputType;
import android.text.TextWatcher;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.accessibility.AccessibilityNodeInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.LinkedHashMap;
import java.util.Map;
import javax.crypto.AEADBadTagException;
import org.json.JSONArray;
import org.json.JSONObject;

/** L'appli : les mêmes écrans que Trousseau, en modèle réduit, avec les mêmes textes et les mêmes étiquettes. */
public class Accueil extends Activity {
    static final String[] PASTILLES = {"Mots de passe", "Cartes", "E-mails"};
    private static final String[] AJOUTER = {"Ajouter un mot de passe", "Ajouter une carte", "Ajouter un e-mail"};
    private static final int[] ID_PASTILLES = {R.id.pastille_MOT_DE_PASSE, R.id.pastille_CARTE, R.id.pastille_EMAIL};
    private static final int[] ID_AJOUTER = {R.id.ajouter_mot_de_passe, R.id.ajouter_carte, R.id.ajouter_email};
    private static final Object[][][] CHAMPS = {
            {{"nom", "Nom", R.id.nom}, {"identifiant", "Identifiant ou e-mail", R.id.identifiant}, {"motdepasse", "Mot de passe", R.id.motdepasse}},
            {{"nom", "Nom", R.id.nom}, {"numero", "Numéro", R.id.numero}, {"expiration", "Expiration", R.id.expiration},
                    {"cvc", "Code au dos", R.id.cvc}, {"titulaire", "Titulaire", R.id.titulaire}},
            {{"nom", "Nom", R.id.nom}, {"adresse", "Adresse e-mail", R.id.adresse}}};
    private static final int CHOISIR_ENDROIT = 1, CHOISIR_FICHIER = 2;

    private interface Action { void faire() throws Exception; }
    private interface AvecCle { void faire(byte[] cle) throws Exception; }

    private LinearLayout page, bas;
    private int genre;
    private String aEnregistrer; // la sauvegarde, chiffrée, pendant que la personne choisit l'endroit

    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        liste();
    }

    // ----- la liste -----

    private void liste() {
        ecran("Mon trousseau", false);
        bouton(page, R.id.reglages, "Réglages", () -> { ecran("Réglages", false); bouton(page, R.id.sauvegarde, "Sauvegarde", this::sauvegarde); });
        JSONArray t = Reserve.lire(this);
        if (t.length() == 0) {
            for (int g = 0; g < 3; g++) { int ce = g; bouton(page, ID_AJOUTER[g], AJOUTER[g], () -> formulaire(ce, new JSONObject(), null)); }
            bouton(page, 0, "Restaurer une sauvegarde", this::sauvegarde);
            return;
        }
        LinearLayout pastilles = new LinearLayout(this), lignes = new LinearLayout(this);
        lignes.setOrientation(LinearLayout.VERTICAL);
        for (int g = 0; g < 3; g++) { int ce = g; bouton(pastilles, ID_PASTILLES[g], PASTILLES[g], () -> { genre = ce; liste(); }); }
        page.addView(pastilles);
        if (t.length() > 8) {
            EditText r = champ(page, R.id.rechercher, "Rechercher", InputType.TYPE_CLASS_TEXT);
            r.addTextChangedListener(new TextWatcher() {
                @Override public void beforeTextChanged(CharSequence s, int d, int n, int a) { }
                @Override public void onTextChanged(CharSequence s, int d, int n, int a) { }
                @Override public void afterTextChanged(Editable e) { lignes(lignes, t, e.toString()); }
            });
        }
        page.addView(lignes);
        lignes(lignes, t, "");
        bouton(bas, R.id.ajouter, AJOUTER[genre], () -> formulaire(genre, new JSONObject(), null));
    }

    /** Toutes les catégories pendant une recherche, sinon celle de la pastille. */
    private void lignes(LinearLayout p, JSONArray t, String cherche) {
        p.removeAllViews();
        for (int i = 0; i < t.length(); i++) {
            JSONObject f = t.optJSONObject(i);
            String nom = f.optString("nom"), visible = f.optString("visible");
            if (cherche.isEmpty() ? f.optInt("genre") != genre : !(nom + visible).toLowerCase().contains(cherche.toLowerCase())) continue;
            LinearLayout l = new LinearLayout(this);
            l.setOrientation(LinearLayout.VERTICAL);
            l.setPadding(0, 16, 0, 16);
            texte(l, nom);
            texte(l, f.optInt("genre") == 1 ? "•••• " + visible : visible);
            l.setOnClickListener(v -> oser(() -> {
                if (f.has("scelle")) empreinte(nom, () -> { }, cle -> lecture(f, Reserve.ouvrir(f, cle), cle));
                else lecture(f, new JSONObject().put("adresse", visible), null);
            }));
            p.addView(l);
        }
        if (p.getChildCount() == 0) texte(p, cherche.isEmpty() ? "Rien pour l'instant." : "Aucune fiche trouvée.");
    }

    private void lecture(JSONObject f, JSONObject valeurs, byte[] cle) {
        int g = f.optInt("genre");
        ecran(f.optString("nom"), g != 2);
        for (Object[] c : CHAMPS[g]) {
            String quoi = (String) c[0];
            if (!valeurs.has(quoi)) continue;
            TextView v = texte(page, valeurs.optString(quoi));
            if (g == 2 || quoi.equals("identifiant") || quoi.equals("titulaire")) continue;
            v.setAccessibilityDelegate(new View.AccessibilityDelegate() { // un secret s'annonce sans se lire
                @Override public void onInitializeAccessibilityNodeInfo(View vue, AccessibilityNodeInfo n) {
                    super.onInitializeAccessibilityNodeInfo(vue, n);
                    n.setText(c[1] + " affiché à l'écran");
                }
            });
        }
        if (g == 0) bouton(page, R.id.copier_MOT_DE_PASSE, "Copier", () -> copier(valeurs.getString("motdepasse")));
        bouton(page, R.id.modifier, "Modifier", () -> { f.put("clair", valeurs); formulaire(g, f, cle); });
        bouton(page, R.id.supprimer, "Supprimer", () -> new AlertDialog.Builder(this)
                .setTitle("Supprimer «\u00a0" + f.optString("nom") + "\u00a0»\u00a0?").setMessage("Cette fiche sera effacée de ce téléphone.")
                .setPositiveButton("Supprimer", (d, n) -> oser(() -> {
                    Reserve.ranger(this, new JSONObject().put("id", f.getLong("id")));
                    liste();
                })).setNegativeButton("Garder", null).show());
    }

    private void copier(String secret) {
        ClipData copie = ClipData.newPlainText("Faux", secret);
        PersistableBundle discret = new PersistableBundle();
        discret.putBoolean("android.content.extra.IS_SENSITIVE", true); // Android 13 et suivants ne le montrent pas
        copie.getDescription().setExtras(discret);
        ClipboardManager presse = getSystemService(ClipboardManager.class);
        presse.setPrimaryClip(copie);
        texte(page, "Copié, effacé dans une minute");
        new Handler(Looper.getMainLooper()).postDelayed(presse::clearPrimaryClip, 60_000);
    }

    // ----- le formulaire -----

    /** [cle] : celle de la lecture ; modifier ne redemande pas l'empreinte. */
    private void formulaire(int g, JSONObject f, byte[] cle) {
        ecran(cle == null ? "Nouvelle fiche" : "Modifier", g != 2);
        genre = g;
        JSONObject clair = f.optJSONObject("clair");
        Map<String, EditText> champs = new LinkedHashMap<>();
        for (Object[] c : CHAMPS[g]) {
            String quoi = (String) c[0];
            int type = quoi.equals("numero") || quoi.equals("cvc") ? InputType.TYPE_CLASS_NUMBER
                    : quoi.equals("expiration") ? InputType.TYPE_CLASS_DATETIME : InputType.TYPE_CLASS_TEXT
                    | (quoi.equals("motdepasse") ? InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
                    : quoi.equals("adresse") ? InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS : 0);
            EditText e = champ(page, (int) c[2], (String) c[1], type);
            if (clair != null) e.setText(quoi.equals("nom") ? f.optString("nom") : clair.optString(quoi));
            champs.put(quoi, e);
        }
        bouton(bas, R.id.enregistrer, "Enregistrer", () -> {
            JSONObject secrets = new JSONObject();
            for (Map.Entry<String, EditText> e : champs.entrySet()) secrets.put(e.getKey(), e.getValue().getText().toString());
            f.put("id", f.optLong("id", System.nanoTime())).put("genre", g).put("nom", secrets.remove("nom")).remove("clair");
            String chiffres = secrets.optString("numero");
            f.put("visible", g == 0 ? secrets.getString("identifiant") : g == 2 ? secrets.getString("adresse")
                    : chiffres.substring(Math.max(0, chiffres.length() - 4)));
            AvecCle ranger = k -> { if (g != 2) Reserve.sceller(f, secrets, k); Reserve.ranger(this, f); liste(); };
            if (g == 2 || cle != null) ranger.faire(cle); else empreinte("Enregistrer dans le trousseau", () -> { }, ranger);
        });
    }

    // ----- la sauvegarde -----

    private void sauvegarde() {
        ecran("Sauvegarde", false);
        if (Reserve.lire(this).length() > 0) bouton(page, R.id.sauvegarder, "Faire une sauvegarde", () -> phrase(p ->
                empreinte("Faire une sauvegarde", () -> { }, cle -> {
                    aEnregistrer = Reserve.sauvegarder(this, cle, p);
                    startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType("application/json").putExtra(Intent.EXTRA_TITLE, "trousseau-" + LocalDate.now() + ".json"), CHOISIR_ENDROIT);
                })));
        bouton(page, R.id.restaurer, "Restaurer une sauvegarde", () -> startActivityForResult(
                new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), CHOISIR_FICHIER));
    }

    private interface AvecPhrase { void faire(String phrase) throws Exception; }

    private void phrase(AvecPhrase suite) {
        ecran("Sauvegarde", true);
        EditText e = champ(page, R.id.phrase, "Phrase de la sauvegarde", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD);
        bouton(bas, R.id.continuer, "Continuer", () -> suite.faire(e.getText().toString()));
    }

    @Override
    protected void onActivityResult(int demande, int resultat, Intent rendu) {
        super.onActivityResult(demande, resultat, rendu);
        if (resultat != RESULT_OK) return;
        Uri fichier = rendu.getData();
        oser(() -> {
            if (demande == CHOISIR_ENDROIT) {
                try (OutputStream o = getContentResolver().openOutputStream(fichier)) { o.write(aEnregistrer.getBytes(StandardCharsets.UTF_8)); }
                sauvegarde();
                message("Sauvegarde enregistrée.", "Vérifiez que vous avez noté la phrase.");
                return;
            }
            String lu;
            try (InputStream i = getContentResolver().openInputStream(fichier)) { lu = new String(i.readAllBytes(), StandardCharsets.UTF_8); }
            phrase(p -> {
                JSONArray t;
                try { t = Reserve.relire(lu, p); }
                catch (AEADBadTagException e) { texte(page, "Cette phrase n'ouvre pas ce fichier."); return; }
                empreinte("Restaurer une sauvegarde", () -> { }, cle -> {
                    for (int i = 0; i < t.length(); i++) {
                        JSONObject f = t.getJSONObject(i), clair = (JSONObject) f.remove("clair");
                        if (clair != null) Reserve.sceller(f, clair, cle);
                        Reserve.ranger(this, f);
                    }
                    liste();
                    message("Sauvegarde restaurée.", t.length() + " fiches ajoutées.");
                });
            });
        });
    }

    // ----- les briques -----

    private void ecran(String titre, boolean secret) {
        if (secret) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
        LinearLayout tout = new LinearLayout(this);
        tout.setOrientation(LinearLayout.VERTICAL);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        bas = new LinearLayout(this);
        ScrollView s = new ScrollView(this);
        s.addView(page);
        tout.addView(s, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        tout.addView(bas);
        tout.setOnApplyWindowInsetsListener((v, i) -> {
            Insets b = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
            v.setPadding(b.left, b.top, b.right, b.bottom);
            return WindowInsets.CONSUMED;
        });
        getWindow().setDecorFitsSystemWindows(false);
        setContentView(tout);
        texte(page, titre);
    }

    private void empreinte(String titre, Runnable sinon, AvecCle suite) throws Exception {
        Empreinte.demander(this, titre, Reserve.serrure(this), serrure -> suite.faire(Reserve.cle(this, serrure)), sinon);
    }

    private void oser(Action a) {
        try { a.faire(); } catch (Exception e) { Log.e("FAUX", "erreur", e); message("Erreur", e.toString()); }
    }

    private void message(String titre, String texte) {
        new AlertDialog.Builder(this).setTitle(titre).setMessage(texte).setPositiveButton(android.R.string.ok, null).show();
    }

    private void bouton(LinearLayout p, int id, String texte, Action a) {
        Button b = new Button(this);
        if (id != 0) b.setId(id);
        b.setText(texte);
        b.setAllCaps(false);
        b.setOnClickListener((View v) -> oser(a));
        p.addView(b);
    }

    private EditText champ(LinearLayout p, int id, String nom, int type) {
        EditText e = new EditText(this);
        e.setId(id);
        e.setHint(nom);
        e.setInputType(type);
        p.addView(e);
        return e;
    }

    private TextView texte(LinearLayout p, String s) {
        TextView v = new TextView(this);
        v.setText(s);
        v.setTextSize(18);
        p.addView(v);
        return v;
    }
}

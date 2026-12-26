package fr.essai.faux;

import android.app.Activity;
import android.app.AlertDialog;
import android.graphics.Insets;
import android.os.Bundle;
import android.text.InputType;
import android.util.Log;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/** L'appli : la liste des fiches et l'ajout. */
public class Accueil extends Activity {
    @Override
    protected void onCreate(Bundle etat) {
        super.onCreate(etat);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        liste();
    }

    private LinearLayout page() {
        LinearLayout p = new LinearLayout(this);
        p.setOrientation(LinearLayout.VERTICAL);
        ScrollView s = new ScrollView(this);
        s.addView(p);
        s.setOnApplyWindowInsetsListener((v, i) -> {
            Insets b = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.ime());
            v.setPadding(b.left, b.top, b.right, b.bottom);
            return WindowInsets.CONSUMED;
        });
        getWindow().setDecorFitsSystemWindows(false);
        setContentView(s);
        return p;
    }

    private void liste() {
        LinearLayout p = page();
        texte(p, "Mon trousseau");
        JSONArray t = Reserve.lire(this);
        for (int i = 0; i < t.length(); i++) {
            JSONObject f = t.optJSONObject(i);
            texte(p, f.optString("nom"));
            texte(p, f.optString("visible"));
        }
        Button b = new Button(this);
        b.setText("Ajouter");
        b.setOnClickListener(v -> new AlertDialog.Builder(this)
                .setItems(new String[] {"Mot de passe", "Carte", "E-mail"}, (d, n) -> formulaire(n)).show());
        p.addView(b);
    }

    private void formulaire(int genre) {
        LinearLayout p = page();
        Map<String, EditText> c = new LinkedHashMap<>();
        int t = InputType.TYPE_CLASS_TEXT, mdp = t | InputType.TYPE_TEXT_VARIATION_PASSWORD, n = InputType.TYPE_CLASS_NUMBER;
        champ(p, c, "nom", "Nom", R.id.nom, t);
        if (genre == 0) {
            champ(p, c, "identifiant", "Identifiant", R.id.identifiant, t);
            champ(p, c, "motdepasse", "Mot de passe", R.id.motdepasse, mdp);
        } else if (genre == 1) {
            champ(p, c, "numero", "Numéro", R.id.numero, n);
            champ(p, c, "expiration", "Expiration (MM/AA)", R.id.expiration, InputType.TYPE_CLASS_DATETIME);
            champ(p, c, "cvc", "CVC", R.id.cvc, n | InputType.TYPE_NUMBER_VARIATION_PASSWORD);
            champ(p, c, "titulaire", "Titulaire", R.id.titulaire, t);
        } else {
            champ(p, c, "adresse", "Adresse e-mail", R.id.adresse, t | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        }
        Button b = new Button(this);
        b.setId(R.id.enregistrer);
        b.setText("Enregistrer");
        b.setOnClickListener(v -> enregistrer(genre, c));
        p.addView(b);
    }

    private void enregistrer(int genre, Map<String, EditText> c) {
        try {
            JSONObject f = new JSONObject().put("genre", genre).put("nom", c.get("nom").getText().toString());
            JSONObject secrets = new JSONObject();
            for (Map.Entry<String, EditText> e : c.entrySet()) secrets.put(e.getKey(), e.getValue().getText().toString());
            if (genre == 2) {
                Reserve.ajouter(this, f.put("visible", secrets.getString("adresse")));
                liste();
                return;
            }
            String numero = secrets.optString("numero");
            f.put("visible", genre == 0 ? secrets.getString("identifiant")
                    : "•••• " + numero.substring(Math.max(0, numero.length() - 4)));
            Empreinte.demander(this, "Enregistrer dans le trousseau", Reserve.pourChiffrer(), cipher -> {
                Reserve.sceller(f, secrets, cipher);
                Reserve.ajouter(this, f);
                liste();
            }, null);
        } catch (Exception e) {
            Log.e("FAUX", "enregistrer", e);
            texte(page(), "Erreur : " + e);
        }
    }

    private void champ(LinearLayout p, Map<String, EditText> c, String cle, String nom, int id, int type) {
        EditText e = new EditText(this);
        e.setId(id);
        e.setHint(nom);
        e.setInputType(type);
        c.put(cle, e);
        p.addView(e);
    }

    private void texte(LinearLayout p, String s) {
        TextView v = new TextView(this);
        v.setText(s);
        v.setTextSize(18);
        p.addView(v);
    }
}

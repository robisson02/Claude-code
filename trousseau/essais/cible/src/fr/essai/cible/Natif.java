package fr.essai.cible;

import static android.text.InputType.*;

import android.content.Intent;
import android.text.Editable;
import android.text.InputFilter;
import android.text.TextWatcher;
import android.view.View;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import java.util.LinkedHashMap;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/** Champs Android ordinaires. « am start -n fr.essai.cible/.Natif --es champ motdepasse [--ez vider true] » en vise un. */
public class Natif extends Base {
    private final Map<String, EditText> champs = new LinkedHashMap<>();
    private LinearLayout liste;

    @Override
    protected View contenu() {
        liste = new LinearLayout(this);
        liste.setOrientation(LinearLayout.VERTICAL);
        champ("message", "Message", R.id.message, TYPE_CLASS_TEXT | TYPE_TEXT_FLAG_CAP_SENTENCES | TYPE_TEXT_FLAG_AUTO_CORRECT
                | TYPE_TEXT_FLAG_MULTI_LINE);
        champ("texte", "Texte", R.id.texte, TYPE_CLASS_TEXT);
        // Comme la barre d'adresse d'un navigateur : la touche Entrée devient « Accès », et la page part avec ce qui est écrit.
        EditText site = champ("site", "Site", R.id.site, TYPE_CLASS_TEXT | TYPE_TEXT_VARIATION_URI);
        site.setImeOptions(EditorInfo.IME_ACTION_GO);
        site.setOnEditorActionListener((v, action, touche) -> action == EditorInfo.IME_ACTION_GO);
        champ("email", "E-mail", R.id.email, TYPE_CLASS_TEXT | TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
        champ("identifiant", "Identifiant", R.id.identifiant, TYPE_CLASS_TEXT | TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        champ("motdepasse", "Mot de passe", R.id.motdepasse, TYPE_CLASS_TEXT | TYPE_TEXT_VARIATION_PASSWORD);
        // Le numéro se regroupe par 4, comme sur la plupart des pages de paiement.
        champ("carte", "Numéro de carte", R.id.carte, TYPE_CLASS_NUMBER).addTextChangedListener(new Format(4, " ", 16));
        // MM/AA : la version soignée (ne garde que les chiffres)…
        champ("expiration", "Expiration", R.id.expiration, TYPE_CLASS_NUMBER).addTextChangedListener(new Format(2, "/", 4));
        // … et la version naïve très répandue (ajoute « / » quand il y a deux chiffres, coupe à 5 caractères).
        EditText naif = champ("expiration_naif", "MM/AA", R.id.expiration_naif, TYPE_CLASS_NUMBER);
        naif.setFilters(new InputFilter[] {new InputFilter.LengthFilter(5)});
        naif.addTextChangedListener(new Apres(t -> { if (t.length() == 2) t.append("/"); }));
        EditText cvc = champ("cvc", "CVC", R.id.cvc, TYPE_CLASS_NUMBER | TYPE_NUMBER_VARIATION_PASSWORD);
        cvc.setFilters(new InputFilter[] {new InputFilter.LengthFilter(4)});
        champ("nom", "Titulaire", R.id.nom, TYPE_CLASS_TEXT | TYPE_TEXT_VARIATION_PERSON_NAME | TYPE_TEXT_FLAG_CAP_WORDS);
        ScrollView defilant = new ScrollView(this);
        defilant.addView(liste);
        return defilant;
    }

    /** [indice] : le texte grisé, comme dans une vraie appli. Notre clavier s'en sert pour reconnaître le champ. */
    private EditText champ(String nom, String indice, int id, int type) {
        EditText e = new EditText(this);
        e.setId(id);
        e.setHint(indice);
        // Champs serrés : les onze tiennent au-dessus du clavier, le pilote n'a presque jamais à faire défiler.
        e.setTextSize(13);
        int marge = Math.round(5 * getResources().getDisplayMetrics().density);
        e.setPadding(marge, marge, marge, marge);
        e.setMinimumHeight(0);
        e.setMinHeight(0);
        // setInputType(NUMBER) refuserait les « / » et espaces ajoutés par la mise en forme : comme les pages de
        // paiement, on n'annonce le type « nombre » qu'au clavier.
        if (type == TYPE_CLASS_NUMBER) e.setRawInputType(type); else e.setInputType(type);
        e.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
        e.addTextChangedListener(new Apres(t -> repeter()));
        champs.put(nom, e);
        liste.addView(e);
        return e;
    }

    /** Recopie toutes les valeurs, mots de passe compris (données inventées), dans la ligne du haut. */
    private void repeter() {
        StringBuilder b = new StringBuilder();
        champs.forEach((nom, e) -> { if (e.length() > 0) b.append(nom).append("=[").append(e.getText()).append("] "); });
        echo.setText(b);
    }

    @Override
    protected void viser(Intent demande) {
        if (demande.getBooleanExtra("vider", false)) champs.values().forEach(e -> e.setText(""));
        EditText e = champs.get(demande.getStringExtra("champ"));
        if (e == null) return;
        e.requestFocus();
        e.post(() -> getSystemService(InputMethodManager.class).showSoftInput(e, 0));
    }

    @Override
    protected JSONObject champs() throws JSONException {
        JSONObject tous = new JSONObject();
        for (Map.Entry<String, EditText> c : champs.entrySet()) {
            EditText e = c.getValue();
            tous.put(c.getKey(), place(e).put("valeur", e.getText().toString()).put("vise", e.isFocused())
                    .put("curseur", e.getSelectionStart())
                    .put("composition", BaseInputConnection.getComposingSpanStart(e.getText()) >= 0));
        }
        return tous;
    }

    interface Suite { void faire(Editable t); }

    static class Apres implements TextWatcher {
        private final Suite suite;
        private boolean occupe;
        Apres(Suite suite) { this.suite = suite; }
        @Override public void beforeTextChanged(CharSequence s, int d, int n, int a) { }
        @Override public void onTextChanged(CharSequence s, int d, int n, int a) { }
        @Override public void afterTextChanged(Editable t) {
            if (occupe) return;
            occupe = true;
            suite.faire(t);
            occupe = false;
        }
    }

    /** Ne garde que les chiffres (max au plus) et remet le séparateur tous les « pas » chiffres. */
    static class Format extends Apres {
        Format(int pas, String separateur, int max) {
            super(t -> {
                String chiffres = t.toString().replaceAll("[^0-9]", "");
                StringBuilder b = new StringBuilder();
                for (int i = 0; i < Math.min(chiffres.length(), max); i++) {
                    if (i > 0 && i % pas == 0) b.append(separateur);
                    b.append(chiffres.charAt(i));
                }
                if (!b.toString().contentEquals(t)) t.replace(0, t.length(), b);
            });
        }
    }
}

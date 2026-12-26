package fr.essai.cible;

import android.accessibilityservice.AccessibilityService;
import android.graphics.Rect;
import android.os.Build;
import android.view.accessibility.AccessibilityEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;
import java.io.FileDescriptor;
import java.io.PrintWriter;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Les yeux du pilote : « adb shell dumpsys activity service fr.essai.cible/.Yeux 12 » décrit toutes les fenêtres (appli,
 * clavier, demande d'empreinte, verrouillage) en une ligne « YEUX {json} ». Deux raisons de ne pas se contenter de
 * « uiautomator dump » : il faut plusieurs secondes à chaque appel, et HeliBoard ne décrit ses touches que si
 * l'accessibilité était DÉJÀ allumée quand le clavier s'est affiché (MainKeyboardView.setKeyboard).
 *
 * Android coupe un dumpsys de service au bout de 5 secondes. La lecture se fait donc à part : si elle n'est pas finie à
 * temps, la réponse est « YEUX_EN_COURS » et le même numéro, redemandé, rend la même lecture. Le service a son propre
 * processus, sinon il attendrait le fil principal de la cible pendant que celle-ci attend la fin du dumpsys.
 */
public class Yeux extends AccessibilityService {
    private final ExecutorService lecteur = Executors.newSingleThreadExecutor();
    private Future<String> lecture;
    private String numero = "";

    @Override public void onAccessibilityEvent(AccessibilityEvent e) { }
    @Override public void onInterrupt() { }

    @Override
    protected void dump(FileDescriptor fd, PrintWriter sortie, String[] args) {
        String demande = args != null && args.length > 0 ? args[0] : "sans numéro " + System.nanoTime();
        if (!demande.equals(numero)) {
            numero = demande;
            lecture = lecteur.submit(this::fenetres);
        }
        try {
            sortie.println("YEUX " + lecture.get(3, TimeUnit.SECONDS));
        } catch (TimeoutException e) {
            sortie.println("YEUX_EN_COURS");
        } catch (Exception e) {
            sortie.println("YEUX_ERREUR " + e);
        }
    }

    private String fenetres() throws JSONException {
        if (Build.VERSION.SDK_INT >= 33) clearCache();
        JSONArray fenetres = new JSONArray();
        for (AccessibilityWindowInfo f : getWindows()) {
            JSONArray noeuds = new JSONArray();
            Rect r = new Rect();
            f.getBoundsInScreen(r);
            JSONObject j = new JSONObject().put("titre", texte(f.getTitle())).put("type", f.getType())
                    .put("couche", f.getLayer()).put("active", f.isActive()).put("focus", f.isFocused())
                    .put("cadre", cadre(r)).put("noeuds", noeuds);
            AccessibilityNodeInfo racine = f.getRoot();
            if (racine != null) {
                j.put("paquet", texte(racine.getPackageName()));
                decrire(racine, -1, noeuds);
            }
            fenetres.put(j);
        }
        return new JSONObject().put("fenetres", fenetres).toString();
    }

    /** Une liste à plat, chaque nœud avec le rang de son parent : plus simple à parcourir qu'un arbre. */
    private static void decrire(AccessibilityNodeInfo n, int parent, JSONArray liste) throws JSONException {
        Rect r = new Rect();
        n.getBoundsInScreen(r);
        int moi = liste.length();
        String id = texte(n.getViewIdResourceName());
        liste.put(new JSONObject().put("parent", parent).put("id", id.substring(id.indexOf('/') + 1))
                .put("classe", texte(n.getClassName())).put("texte", texte(n.getText())).put("indice", texte(n.getHintText()))
                .put("desc", texte(n.getContentDescription())).put("cadre", cadre(r)).put("visible", n.isVisibleToUser())
                .put("cliquable", n.isClickable()).put("secret", n.isPassword()).put("saisie", n.isEditable())
                .put("vise", n.isFocused()).put("actif", n.isEnabled()).put("defile", n.isScrollable()));
        for (int i = 0; i < n.getChildCount(); i++) {
            AccessibilityNodeInfo enfant = n.getChild(i);
            if (enfant != null) decrire(enfant, moi, liste);
        }
    }

    private static JSONArray cadre(Rect r) {
        return new JSONArray().put(r.left).put(r.top).put(r.right).put(r.bottom);
    }

    private static String texte(CharSequence s) { return s == null ? "" : s.toString(); }
}

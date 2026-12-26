#!/usr/bin/env node
// Ouvre une sauvegarde d'essai dans de vrais navigateurs, comme le ferait une personne qui a perdu son téléphone.
//
//   node trousseau/page/essayer.mjs exemple|<sauvegarde.html> <dossier des captures> chrome|msedge|firefox|safari …
//
// exemple : la page de l'application, avec les données de fabriquer.py, qui ne doivent rien au code de l'application. Sinon, une
// sauvegarde des mêmes fiches (PageDeSauvegardeTest en écrit une dans app/build/essais, avec le code de l'application), ou une du
// téléphone simulé, avec à côté un fichier « … .html.json » qui dit ce qu'on doit y lire.
// Aucune bibliothèque : le protocole WebDriver suffit, et les machines de GitHub ont déjà les navigateurs et leurs pilotes. Ailleurs,
// mettre les pilotes dans PATH, et au besoin CHROME, MSEDGE ou FIREFOX=<le programme>.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { basename, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

let [fichier, sortie, ...navigateurs] = process.argv.slice(2)
if (!navigateurs.length) { console.error('essayer.mjs exemple|<sauvegarde.html> <dossier des captures> chrome|msedge|firefox|safari …'); process.exit(2) }
mkdirSync(sortie, { recursive: true })

const ici = nom => fileURLToPath(new URL(nom, import.meta.url))
if (fichier === 'exemple') {
  const donnees = readFileSync(ici('../ajouts/app/src/test/resources/sauvegarde-python.json'), 'utf8').replaceAll('<', '\\u003c')
  fichier = join(sortie, 'Exemple.html')
  writeFileSync(fichier, readFileSync(ici('../ajouts/app/src/main/assets/sauvegarde.html'), 'utf8').replace('@DONNEES@', () => donnees))
}
// Le tableau que les essais de l'application vérifient aussi : le téléphone et l'ordinateur doivent nettoyer ce qu'on tape pareillement.
const TABLEAU = JSON.parse(readFileSync(ici('../ajouts/app/src/test/resources/normalisation.json'), 'utf8'))
const NETTOYER = readFileSync(ici('source.html'), 'utf8').match(/const SIGNES = [\s\S]*?(?=\r?\n\r?\n)/)[0]

const ATTENDU = existsSync(`${fichier}.json`) ? JSON.parse(readFileSync(`${fichier}.json`, 'utf8')) : {
  question: 'Quel était le surnom de ma grand-mère ?', reponse: 'mamie coeur d\'ete', motDePasse: ' Quatre  MOTS jamaisreunis ',
  fiches: {
    'Banque des Exemples': { 'Identifiant': 'marie.exemple', 'Mot de passe': 'Tulipe-42 zkQ!é<b>' },
    'Boutique Fictive': { 'Identifiant': 'marie@exemple.fr', 'Mot de passe': 'Mimosa_2027' },
    'École de musique': { 'Identifiant': 'famille.exemple', 'Mot de passe': '  deux espaces  ' },
    '<img src=x onerror=alert(1)>': { 'Mot de passe': '</script><script>alert(1)</script>' },
    'Perdue avant': { 'Identifiant': 'ancien', '': 'Le reste avait déjà été perdu quand la sauvegarde a été faite.' },
    'Carte bleue': { 'Numéro': '4242 4242 4242 4242', 'Expiration': '05/31', 'Code au dos': '737', 'Titulaire': 'MARIE EXEMPLE' },
    'American': { 'Numéro': '3782 822463 10005', 'Expiration': '11/29', 'Code au dos': '1234' },
    'Perso': { 'Adresse e-mail': 'marie@exemple.fr' },
    'Travail': { 'Adresse e-mail': 'marie.exemple@societe-des-exemples.example' },
  },
}
const CACHE = { 'Mot de passe': () => '••••••••', 'Numéro': n => '•••• ' + n.slice(-4), 'Code au dos': () => '•••' }

const PILOTES = {
  chrome: ['chromedriver', 'CHROMEWEBDRIVER', p => [`--port=${p}`], { browserName: 'chrome', 'goog:chromeOptions': options(process.env.CHROME) }],
  msedge: ['msedgedriver', 'EDGEWEBDRIVER', p => [`--port=${p}`], { browserName: 'MicrosoftEdge', 'ms:edgeOptions': options(process.env.MSEDGE) }],
  firefox: ['geckodriver', 'GECKOWEBDRIVER', p => ['--port', `${p}`, '--websocket-port', '0'],
    { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'], ...(process.env.FIREFOX && { binary: process.env.FIREFOX }) } }],
  safari: ['safaridriver', '', p => ['--port', `${p}`], { browserName: 'safari' }],
}
function options(programme) {
  return { args: ['--headless=new', '--no-sandbox', '--window-size=1280,900'], ...(programme && { binary: programme }) }
}
const pause = ms => new Promise(suite => setTimeout(suite, ms))
const ecouter = serveur => new Promise(suite => { serveur.listen(0, '127.0.0.1', () => suite(serveur.address().port)) })
const portLibre = async () => { const s = createServer(), port = await ecouter(s); await new Promise(suite => s.close(suite)); return port }

// Dans un cadre qui ne permet que les scripts, comme l'aperçu de Google Drive.
const apercu = createServer((demande, reponse) => {
  reponse.setHeader('content-type', 'text/html; charset=utf-8')
  reponse.end(demande.url === '/page' ? readFileSync(fichier) : demande.url === '/abimee' ? abimee()
    : '<!doctype html><title>Aperçu</title><body style="margin:0"><iframe sandbox="allow-scripts" src="/page" style="display:block;width:100%;height:100vh;border:0"></iframe>')
})
const APERCU = `http://localhost:${await ecouter(apercu)}/`
/** Une lettre changée au milieu des fiches : la réponse et le mot de passe restent les bons. */
const abimee = () => readFileSync(fichier, 'utf8').replace(/("contenu": ?"[^"]{200})(.)/, (_, debut, lettre) => debut + (lettre === 'A' ? 'B' : 'A'))
/**
 * Le pilote de Safari refuse les fichiers. Safari, lui, les ouvre très bien : vérifié sans pilote avec la version 27.2. Sur les Mac de
 * GitHub, ses captures restent vides, même pour une page toute simple : seuls comptent ici le texte, la copie et la recherche.
 */
const facons = nom => [nom === 'safari' ? ['page servie', `${APERCU}page`] : ['fichier', pathToFileURL(resolve(fichier)).href], ['aperçu', APERCU]]

async function essayer(nom) {
  const [pilote, dossier, drapeaux, capacites] = PILOTES[nom]
  const port = await portLibre()
  const programme = process.env[dossier] ? join(process.env[dossier], pilote) : pilote
  const processus = spawn(programme, drapeaux(port), { stdio: 'ignore' })
  let mort = null
  processus.on('error', e => { mort = e }).on('exit', code => { mort ??= new Error(`${pilote} s'est arrêté (${code})`) })
  const demander = async (methode, chemin, corps, delai = 90_000) => {
    const r = await fetch(`http://127.0.0.1:${port}${chemin}`,
      { method: methode, body: corps && JSON.stringify(corps), headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(delai) })
    const { value } = await r.json()
    if (!r.ok) throw Object.assign(new Error(`${chemin.replace(/^\/session\/[^/]*/, '')} : ${value.error}, ${value.message}`), { fige: value.error === 'timeout' })
    return value
  }
  let session, facon = 'démarrage'
  try {
    for (let n = 0; ; n++) try { await demander('GET', '/status'); break } catch (e) { if (mort || n > 300) throw mort ?? e; await pause(100) }
    const ouverte = await demander('POST', '/session', { capabilities: { alwaysMatch: capacites } })
    session = `/session/${ouverte.sessionId}`
    await demander('POST', `${session}/timeouts`, { pageLoad: 60_000 })
    const element = async css => Object.values(await demander('POST', `${session}/element`, { using: 'css selector', value: css }))[0]
    const page = {
      js: (script, ...args) => demander('POST', `${session}/execute/sync`, { script, args }),
      async toucher(css) { await demander('POST', `${session}/element/${await element(css)}/click`, {}) },
      async vider(css) { await demander('POST', `${session}/element/${await element(css)}/clear`, {}) },
      async taper(css, text) { await demander('POST', `${session}/element/${await element(css)}/value`, { text }) },
      texte: css => page.js('return document.querySelector(arguments[0]).innerText', css),
      visible: css => page.js('return !!document.querySelector(arguments[0])?.offsetParent', css),
      async attendre(quoi, oui, delai = 60_000) {
        for (const fin = Date.now() + delai; !(await oui());) { if (Date.now() > fin) throw new Error(`« ${quoi} » n'est pas arrivé`); await pause(50) }
      },
      async photo(etape) {
        const nomDuFichier = [basename(fichier, '.html').replaceAll(' ', '-'), nom, facon, etape].join('-') + '.png'
        writeFileSync(join(sortie, nomDuFichier), Buffer.from(await demander('GET', `${session}/screenshot`), 'base64'))
      },
    }
    const { browserVersion, platformName } = ouverte.capabilities
    for (const [celle, url] of facons(nom)) {
      facon = celle
      await demander('POST', `${session}/url`, { url })
      if (url === APERCU) await demander('POST', `${session}/frame`, { id: { 'element-6066-11e4-a52e-4f735466cecf': await element('iframe') } })
      const duree = await scenario(page, nom)
      console.log(`✔ ${nom} ${browserVersion} (${platformName}), ${facon} : ouverte en ${duree} ms ; fiches, copie et recherche justes`)
    }
    facon = 'fichier abîmé'
    await demander('POST', `${session}/url`, { url: `${APERCU}abimee` })
    await page.attendre('la question', () => page.visible('#fermee'), 20_000)
    await repondre(page, ATTENDU.reponse, ATTENDU.motDePasse)
    await page.attendre('le bon diagnostic', async () => /bon mot de passe, mais ce fichier est abîmé/.test(await page.texte('#message')))
    await page.photo('message')
  } catch (e) {
    const vu = session && await demander('POST', `${session}/execute/sync`, { script: 'return location.href + "\\n" + document.body.innerText', args: [] }, 10_000).catch(() => '')
    e.message = `${nom}, ${facon} : ${e.message}${vu ? `\n--- à l'écran\n${vu.slice(0, 600)}` : ''}`
    throw e
  } finally {
    if (session) await demander('DELETE', session, undefined, 10_000).catch(() => {})
    processus.kill()
  }
}

function pareil(quoi, vu, attendu) {
  const [v, a] = [vu, attendu].map(x => typeof x === 'string' ? x : JSON.stringify(x, null, 1))
  if (v !== a) throw new Error(`${quoi}\n--- attendu\n${a}\n--- vu\n${v}`)
}
const rangees = fiches => Object.keys(fiches).sort().map(nom => [nom, Object.entries(fiches[nom]).sort()])

/** Ce qui se lit à l'écran : { nom de la fiche : { nom de la ligne : valeur } }. */
const LIRE = `return Object.fromEntries([...document.querySelectorAll('article')].filter(a => a.offsetParent).map(a => [a.querySelector('h3').textContent,
  Object.fromEntries([...a.querySelectorAll('.ligne, .aide')].map(l => l.matches('.aide') ? ['', l.textContent]
    : [l.querySelector('.valeur span').textContent, l.querySelector('.valeur b').textContent]))]))`

async function repondre(page, reponse, motDePasse) {
  for (const [css, texte] of [['#reponse', reponse], ['#motdepasse', motDePasse]]) { await page.vider(css); await page.taper(css, texte) }
  await page.toucher('#ouvrir')
}
/** Colle dans ce champ et rend ce qui s'y lit. Sur un Mac, c'est macOS qui le dit : le pilote de Safari ne sait pas taper Cmd+V. */
async function coller(page, css) {
  if (process.platform === 'darwin') return execFileSync('pbpaste', { encoding: 'utf8', env: { ...process.env, LC_CTYPE: 'UTF-8' } })
  await page.toucher(css)
  await page.taper(css, '\uE009v\uE000')
  return page.js('return document.querySelector(arguments[0]).value', css)
}
/** Comme si [minutes] passaient sans que personne ne touche à rien. « window.Date » : Firefox donne à ces scripts-ci leur propre Date. */
const passer = (page, minutes) => page.js('const { Date } = window, vrai = Date.now(); Date.now = () => vrai + arguments[0] * 60_000', minutes)

async function scenario(page, nom) {
  const { question, reponse, motDePasse, fiches } = ATTENDU
  await page.attendre('la question', () => page.visible('#fermee'), 20_000)
  pareil('la question', await page.texte('#question'), question)
  await page.photo('1-fermee')

  const ecarts = await page.js(`${NETTOYER}\nreturn arguments[0].filter(c => (c.champ === 'reponse' ? reponseNette : motDePasseNet)(c.entree) !== c.sortie)`, TABLEAU)
  pareil('la réponse et le mot de passe nettoyés comme sur le téléphone', ecarts, [])

  await page.toucher('#reponse') // dans l'aperçu, le navigateur ne laisse pas la page y mettre le curseur d'elle-même
  await page.taper('#reponse', reponse)
  await page.taper('#motdepasse', 'un autre mot de passe\uE007') // et la touche Entrée
  await page.attendre('le refus', async () => /pas le bon/.test(await page.texte('#message')))
  pareil('rien ne s\'ouvre avec un mauvais mot de passe', await page.visible('#ouverte'), false)

  await passer(page, 4)
  await pause(1_500)
  pareil('ce qui est tapé reste là quatre minutes', await page.js('return document.getElementById("motdepasse").value'), 'un autre mot de passe')
  await passer(page, 5.1)
  await page.attendre('l\'oubli de ce qui est tapé', async () => await page.js('return document.getElementById("reponse").value + document.getElementById("motdepasse").value') === '', 5_000)
  pareil('ce que dit la page', await page.texte('#message'), 'Effacé après 5 minutes sans rien toucher.')

  const debut = Date.now()
  await repondre(page, reponse, motDePasse)
  await page.attendre('l\'ouverture', () => page.visible('#ouverte'))
  const duree = Date.now() - debut
  const date = await page.texte('#quand')
  pareil('la date et le nombre de fiches', date.replace(/^Sauvegarde du \d{1,2} \S+ 20\d\d à \d\d:\d\d, /, ''), `${Object.keys(fiches).length} fiches`)
  const cachees = Object.fromEntries(Object.entries(fiches).map(([f, lignes]) =>
    [f, Object.fromEntries(Object.entries(lignes).map(([l, valeur]) => [l, CACHE[l]?.(valeur) ?? valeur]))]))
  pareil('les fiches, secrets cachés', rangees(await page.js(LIRE)), rangees(cachees))

  const secrets = Object.values(fiches).flatMap(lignes => Object.keys(lignes)).filter(l => CACHE[l]).length
  for (let n = 0; n < secrets; n++) await page.toucher('button[aria-label^="Afficher :"]') // une fois touché, il dit « Masquer »
  pareil('les fiches, secrets affichés', rangees(await page.js(LIRE)), rangees(fiches))
  await page.js('scrollTo(0, 0)')
  await page.photo('2-ouverte')

  const [celle, lignes] = Object.entries(fiches).find(([, l]) => l['Mot de passe'])
  const copier = `button[aria-label="Copier : Mot de passe, ${celle}"]`
  await page.toucher(copier)
  await page.attendre('« Copié »', async () => await page.texte(copier) === 'Copié', 2_000)
  pareil('ce qui se colle', await coller(page, '#chercher'), lignes['Mot de passe'])

  const sansAccents = t => t.normalize('NFD').replace(/\p{M}/gu, '')
  const accentuee = Object.keys(fiches).find(f => sansAccents(f) !== f) ?? celle
  await page.vider('#chercher')
  await page.taper('#chercher', sansAccents(accentuee).toUpperCase())
  pareil('la recherche, sans accents ni minuscules', Object.keys(await page.js(LIRE)), [accentuee])
  const reseau = await page.js(`return performance.getEntriesByType('resource').map(r => r.name).filter(n => !n.startsWith('data:'))`)
  pareil('rien n\'est demandé au réseau', reseau, [])

  await page.toucher('#refermer')
  pareil('refermée, elle ne garde rien', await page.js(`return document.querySelectorAll('article').length + document.getElementById('motdepasse').value`), '0')
  pareil('le mot de passe copié ne se colle plus', await coller(page, '#reponse'), ' ')

  await repondre(page, reponse, motDePasse)
  await page.attendre('la réouverture', () => page.visible('#ouverte'))
  await passer(page, 5.1)
  await page.attendre('la fermeture après cinq minutes', async () => !await page.visible('#ouverte'), 5_000)
  pareil('ce que dit la page', await page.texte('#message'), 'Refermée après 5 minutes sans rien toucher.')
  return duree
}

/** Sur les machines de GitHub, Edge s'est déjà figé avant même de charger la page. Il repart une fois ; une page en cause le figerait encore. */
async function essayerOuRelancer(nom) {
  try { await essayer(nom) } catch (e) {
    if (!e.fige) throw e
    console.log(`⚠ ${e.message}\n${nom} n'a rien chargé en une minute : il est relancé`)
    await essayer(nom)
  }
}

const echecs = (await Promise.allSettled(navigateurs.map(essayerOuRelancer))).filter(r => r.status === 'rejected')
apercu.close()
for (const { reason } of echecs) console.error(`✗ ${reason.message}`)
process.exit(echecs.length ? 1 : 0)

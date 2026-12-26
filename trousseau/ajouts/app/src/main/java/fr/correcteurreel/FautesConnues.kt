package fr.correcteurreel

/**
 * Des fautes si courantes que leur correction est certaine, là où la ressemblance tromperait le moteur (« trés » → « tes »,
 * « jeudit » → « jeu dit ») ou le ferait hésiter. Une par ligne : la faute, puis ce qu'il faut écrire.
 */
internal val FAUTES_CONNUES: Map<String, String> = """
accomoder accommoder
allourdir alourdir
annullation annulation
appeller appeler
aprés après
assenceur ascenseur
attens attends
au-revoir au revoir
aurevoir au revoir
avai avais
avont avons
baggage bagage
baggages bagages
bien-sur bien sûr
bien-sûr bien sûr
biensur bien sûr
biensûr bien sûr
bizard bizarre
bonjoure bonjour
bonsoire bonsoir
boulverser bouleverser
cauchemard cauchemar
cauchemards cauchemars
certe certes
champignion champignon
champignions champignons
chauffeure chauffeur
clea cela
colége collège
comerçant commerçant
comerçants commerçants
commende commande
commendes commandes
compren comprends
comprens comprends
connection connexion
connections connexions
consomation consommation
copin copain
copins copains
couriel courriel
courier courrier
courrir courir
croi crois
croivent croient
croyent croient
demin demain
différament différemment
dilemne dilemme
discution discussion
discutions discussions
disez dites
doi dois
dormie dormi
embarassant embarrassant
embarasser embarrasser
enfait en fait
enfaite en fait
enfint enfin
est-ce-que est-ce que
evidament évidemment
evidement évidemment
exhorbitant exorbitant
fai fais
faisez faites
fau faut
flème flemme
fréquament fréquemment
gentillement gentiment
hiérachie hiérarchie
horreure horreur
humeure humeur
hôpitale hôpital
impécable impeccable
infractus infarctus
inprimante imprimante
inprimer imprimer
jattend j'attends
jeudit jeudi
jusqua jusqu'à
jétais j'étais
language langage
longtant longtemps
lontemp longtemps
lundit lundi
malgrés malgré
mardit mardi
mourrir mourir
nessecaire nécessaire
nourir nourrir
occurence occurrence
ortographe orthographe
ouai ouais
par-contre par contre
paralèle parallèle
parmis parmi
pasport passeport
patiamment patiemment
peus peux
pluspart plupart
prenent prennent
prens prends
psycologue psychologue
quelque-chose quelque chose
quelquechose quelque chose
quesque qu'est-ce que
rappeller rappeler
recomander recommander
recommendation recommandation
recommendations recommandations
recut reçu
remerciment remerciement
remerciments remerciements
rendévous rendez-vous
restorant restaurant
restorants restaurants
revoire revoir
rhytme rythme
ritme rythme
samedit samedi
sandwish sandwich
sandwitch sandwich
sinonyme synonyme
sourir sourire
succé succès
succés succès
sui suis
symphatique sympathique
tout-à-fait tout à fait
touts tous
traditionel traditionnel
trés très
vacence vacances
vacences vacances
vai vais
vait vais
vendredit vendredi
veus veux
vien viens
vivment vivement
voi vois
volontié volontiers
voyent voient
vrément vraiment
yahourt yaourt
yahourts yaourts
étai étais
étée été
étées été
évidament évidemment
évidement évidemment
""".trim().lines().associate { it.substringBefore(' ') to it.substringAfter(' ') }

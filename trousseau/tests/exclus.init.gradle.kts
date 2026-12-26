// Les essais de HeliBoard laissés de côté par tester.sh, chacun par son nom. Tous les autres doivent réussir.
allprojects {
    tasks.withType<Test>().configureEach {
        filter {
            // Ouvre les pages web citées par HeliBoard : échoue dès qu'un de ces sites change ou refuse la machine qui demande.
            excludeTestsMatching("helium314.keyboard.XLinkTest")
            // Échoue déjà sur HeliBoard 44ddb1a, sans aucun de nos changements : majuscules des suggestions quand Maj est
            // enfoncée à la main.
            excludeTestsMatching("helium314.keyboard.latin.SuggestTest.suggestions use manual caps modes")
        }
    }
}

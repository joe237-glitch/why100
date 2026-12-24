# why100

**Pourquoi mon client a-t-il payé 100 fois trop ?**

Le yen et le franc CFA n'ont pas de centimes. Un code qui fait toujours `montant * 100` transforme 500 ¥ en 50 000 ¥. La correction habituelle est une liste de devises « sans décimales », et cette liste est souvent fausse elle aussi. why100 lit ton code et trouve les deux.

```
$ npx github:joe237-glitch/why100

3 places to check in 3 files

src/checkout.js:4
    Stripe takes XOF without cents: this * 100 charges 100 times too much

src/razorpay.js:4
    * 100 for every currency: right for USD, 100 times too much for JPY or XOF with Razorpay

src/stripe.js:3
    UGX should not be in this list: Stripe lists UGX with the zero-decimal currencies, then says under "Special cases" that 5 UGX is sent as 500
    missing for Stripe: XOF
```

L'outil répond en anglais. Ici, il trouve trois endroits : un paiement en FCFA multiplié par 100, un `* 100` appliqué à toutes les devises, et une liste où le shilling ougandais (UGX) est en trop et où le FCFA (XOF) manque.

Il demande Node 20 ou plus récent, n'installe rien d'autre et n'envoie rien : il lit seulement les fichiers de ton ordinateur.

## Une devise, plusieurs réponses

Il n'existe pas une seule bonne liste. Chaque prestataire a la sienne :

```
$ npx github:joe237-glitch/why100 500 XOF

To charge 500 XOF, send:

  Stripe          500
  Adyen           500
  Checkout.com    500
  Razorpay        500
  Paystack      50000  XOF has no cents, and Paystack still wants the amount multiplied by 100
  PayPal            -  not supported
```

Pour faire payer 500 FCFA, il faut donc envoyer 500 à Stripe et 50000 à Paystack. Essaie aussi `100 CLP`, `5 UGX` ou `1000 HUF`. Les règles viennent de la page de chaque prestataire, et chaque résultat donne cette page et le jour où elle a été lue.

## Est-ce fréquent ?

Le 24 décembre 2026, nous avons lancé why100 sur 2 369 paquets publiés qui parlent de paiement (npm, PyPI et RubyGems). 23 avaient une liste fausse ou incomplète, dont 16 à cause de l'UGX ou de l'ISK chez Stripe. 23 avaient un `* 100` pour toutes les devises, ce qui ne pose problème que si on accepte une devise sans centimes.

## Ce qu'il trouve

| Trouvé | Exemple |
|---|---|
| Une devise sans centimes, multipliée par 100 | `amount: price * 100, currency: 'jpy'` |
| Un `* 100` quelle que soit la devise | `amount: price * 100, currency` |
| Une liste avec une devise en trop | `UGX` pour Stripe, `CLP` pour Adyen |
| Une liste où il manque des devises | `['JPY', 'KRW']` |

Prestataires : Stripe, Adyen, Checkout.com, Razorpay, Paystack et PayPal.
Langages : JavaScript, TypeScript, Python, PHP, Ruby, Go, Java, Kotlin, Swift, Dart, C#, Rust, Scala et Elixir.

## Options

| Option | Ce qu'elle fait |
|---|---|
| `why100 <dossier ou fichier>` | contrôle ce code (par défaut : ce dossier) |
| `--provider <nom>` | nomme ton prestataire quand le code ne le dit pas |
| `--tests` | contrôle aussi les fichiers de tests |
| `--json` | sortie JSON |

Mets `why100-ignore` dans un commentaire sur la ligne, ou juste au-dessus, pour la passer. Codes de sortie : `0` rien trouvé, `1` quelque chose à vérifier, `2` option ou fichier faux. On peut donc l'utiliser en CI.

## Utiliser les règles dans ton code

```js
import { toProvider } from 'why100';

toProvider('19.99', 'USD', 'stripe'); // 1999
toProvider(500, 'XOF', 'paystack');   // 50000
toProvider(1000, 'HUF', 'paypal');    // "1000"
toProvider('9.99', 'JPY', 'stripe');  // erreur : Stripe ne prend pas de décimales en JPY
```

```bash
npm install github:joe237-glitch/why100
```

## Bon à savoir

- **Il lit le texte, il n'exécute pas ton code.** Il peut rater une erreur, et il peut montrer une ligne qui est juste. Lis chaque résultat avant de changer quoi que ce soit.
- **Il se tait quand il ne sait pas.** Une liste pour un prestataire dont il n'a pas les règles est affichée « not checked », et jamais jugée avec les règles d'un autre.
- **Les devises à trois décimales chez Stripe** (KWD, BHD et d'autres) ne sont plus sur la page de Stripe, donc why100 ne donne pas de réponse pour elles.
- **Les règles changent.** Vérifie la page indiquée avant de mettre en ligne, et ouvre une « issue » si une règle a bougé.
- **Alternative.** [Currency Minor Unit Lint](https://getreadystack.com/tools/currency-minor-unit-lint) a plus de sortes de règles, comme les nombres à virgule et les devises retirées. Il est gratuit pour le fichier ouvert et payant pour un dépôt entier.

## Contribuer

Lance les tests avec `node --test`. Pour ajouter un prestataire, ajoute sa page et ses listes dans `src/rules.js`.

À voir aussi : [whyperm](https://github.com/joe237-glitch/whyperm) (quelle bibliothèque a ajouté cette permission ?) et [whyso](https://github.com/joe237-glitch/whyso) (quelle bibliothèque bloque les pages de 16 Ko ?).

[Licence MIT](LICENSE). [Read in English](README.md).

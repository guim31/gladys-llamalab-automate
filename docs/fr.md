# LlamaLab Automate

Lancez des flux [Automate](https://llamalab.com/automate/) sur votre téléphone
Android depuis Gladys : une scène envoie un message (texte ou JSON) par le
service officiel de messages cloud de LlamaLab, et un flux qui commence par un
bloc **Cloud message receive** y réagit (afficher une notification, allumer la
lampe torche, ouvrir une appli, dire quelque chose…). Gladys peut aussi vous
envoyer ses propres messages par ce chemin.

> **Développée sans le matériel : vos retours sont les bienvenus.** Cette
> intégration a été testée contre le vrai point d'accès de LlamaLab (champs
> manquants, secret refusé), mais sans le secret d'un vrai compte, ni téléphone
> Android avec Automate, ni installation réelle de Gladys : l'envoi réussi a
> été testé contre un point d'accès simulé, construit d'après la documentation
> de LlamaLab. Si quelque chose ne marche pas comme décrit, dites-le sur le
> [forum Gladys](https://community.gladysassistant.com) ou dans les
> [issues](https://github.com/guim31/gladys-llamalab-automate/issues).

## Ce qu'il vous faut

- Gladys Assistant 5.1.0 ou plus récent, avec un accès à Internet.
- L'appli **Automate** (LlamaLab) sur chaque téléphone ou tablette Android qui
  reçoit les messages, depuis Google Play, avec les services Google Play en
  état de marche.
- Le **compte Google** qu'Automate utilise sur ces téléphones.
- Un **secret** : sur [llamalab.com/automate/cloud](https://llamalab.com/automate/cloud/),
  cliquez sur le bouton à côté de **Secret**, connectez-vous avec un compte
  Google et copiez le secret affiché. En générer un nouveau révoque l'ancien ;
  vous pouvez aussi le révoquer dans les réglages de sécurité de votre compte
  Google.

## Installation

Installez l'intégration depuis **Intégrations → Installer depuis GitHub** avec
l'adresse `https://github.com/guim31/gladys-llamalab-automate`, puis remplissez
sa configuration :

| Champ                        | Quoi saisir                                                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Secret                       | Le secret généré sur llamalab.com. Jamais écrit dans les journaux.                                          |
| Compte Google des téléphones | Le compte qu'Automate utilise sur les téléphones, par ex. `adresse@gmail.com`.                              |
| Appareils (facultatif)       | Des noms courts pour vos appareils : `Cuisine = Google Pixel 8; Tablette = samsung SM-X200`.                |
| Priorité par défaut          | Normale, ou Haute : Haute réveille le téléphone, avec parcimonie (batterie, et Google peut la limiter).     |
| Plafond quotidien            | Le nombre maximal de messages sur 24 heures (100 par défaut) : protège le téléphone d'une scène qui boucle. |
| Langue                       | Langue du message de test, des erreurs transmises aux déclencheurs et de la note sur les images.            |

L'appareil est ce qu'Automate appelle la « marque » de l'appareil : le fabricant
puis le modèle, en respectant la casse (par exemple `Google Pixel 8`). En cas de
doute, envoyez un message depuis ce téléphone avec un bloc **Cloud message
send** : la sortie **From device** du bloc qui le reçoit l'affiche. Sans
appareil, un message part vers tous les appareils du compte.

### Le flux de réception

Dans Automate, créez un flux, démarrez-le et laissez-le tourner :

```
Flow beginning
     │
     ▼
Cloud message receive          To Google account : votre compte
     │                         Payload → variable : payload
     ▼
Notification show              Title : « Gladys »   Message : payload
     │
     └──────────► retour à « Cloud message receive »
```

1. Ajoutez un bloc **Cloud message receive**, choisissez le compte Google, et
   dans **Payload** tapez un nom de variable, `payload`.
2. Reliez-le à ce que le message doit faire : **Notification show** avec
   `payload` comme message, ou un bloc **Expression true?** qui teste
   `payload = "ouvrir_garage"` pour choisir entre plusieurs actions. Un message
   JSON arrive sous forme de dictionnaire : `payload["action"]`.
3. Reliez la fin au bloc **Cloud message receive**, pour que le flux attende le
   message suivant.

Appuyez ensuite sur **Envoyer un message de test** dans la configuration de
l'intégration : le flux reçoit `Message de test de Gladys` (dans la langue de
l'intégration).

## Ce que Gladys envoie

- **Vos messages Gladys** (les messages de vos scènes, les réponses de Gladys,
  ses messages système) : seulement si vous activez **Envoyer mes messages
  Gladys à Automate** dans votre profil Gladys, dans le bloc Automate de « Mon
  compte ». Vous pouvez y donner un autre compte Google, un appareil de la
  liste et une priorité. Le message arrive en texte ; au-delà de 2 Ko il est
  coupé avec « … », et une image de caméra est remplacée par une courte note
  (2 Ko ne peuvent pas la contenir).
- **Les messages de l'action de scène**, en texte ou en JSON.
- **Le message de test** de la configuration et du tableau de bord.

## Tableau de bord

Le widget **LlamaLab Automate** indique si l'intégration est prête (ou quel
réglage manque, ou si Automate a refusé le secret), les messages envoyés sur
les dernières 24 heures face au plafond quotidien, l'heure du dernier, le
dernier échec, et un bouton **Envoyer un test**. La ligne d'échec et le bouton
peuvent chacun être masqués dans les réglages du widget.

## Scènes

### Déclencheurs

- **Message Automate non envoyé** : un message d'une scène ou de Gladys n'a pas
  pu être envoyé. Filtres : la raison (configuration incomplète, secret refusé,
  message refusé, plafond quotidien atteint, trop de messages pour Automate,
  llamalab.com injoignable, pas de réponse claire) et l'émetteur. Variables :
  `reason`, `origin`, `error`. Au plus une fois par raison toutes les 15
  minutes, pour qu'une scène qui y répond ne boucle pas.
- **Plafond quotidien Automate atteint** : les messages des dernières 24 heures
  ont atteint le plafond de la configuration. Une fois, jusqu'à ce que le
  compte redescende. Un message refusé au plafond déclenche aussi **Message Automate non envoyé** (raison : plafond quotidien atteint). Variable : `limit`.

### Actions

**Envoyer un message Automate** : le message (2 Ko au plus, variables de la
scène acceptées), son format (texte par défaut, ou JSON), l'appareil (un nom de
la liste, ou vide pour tous les appareils) et la priorité (vide : celle de la
configuration). Un échec s'arrête sur un message rouge qui dit pourquoi.

### Idées de scènes

- Au coucher du soleil, envoyer `lumieres` à la tablette du salon : son flux
  allume l'écran et ouvre le tableau de bord.
- Quand l'alarme se déclenche, envoyer `{"action":"alarme","piece":"garage"}`
  en JSON avec la priorité Haute : le flux joue un son et affiche la pièce.
- Avec **Message Automate non envoyé**, vous envoyer un message Gladys par un
  autre canal (Telegram, e-mail).

## Dépannage

- **« Secret refusé par Automate »** : le secret a été révoqué (un nouveau a été
  généré, ou l'accès a été retiré du compte Google). Générez-en un sur
  llamalab.com et collez-le dans la configuration.
- **Envoyé, mais rien ne se passe sur le téléphone** : le flux doit tourner, son
  bloc **Cloud message receive** sur le bon compte Google ; l'appareil du
  message doit être écrit exactement comme Automate l'affiche (casse comprise).
  Essayez sans appareil. Les économiseurs de batterie peuvent retarder un
  message de priorité Normale.
- **« Pas de réponse claire d'Automate »** : la requête est partie mais aucune
  réponse n'est revenue. Le message est peut-être arrivé : il n'est pas
  renvoyé, pour qu'un flux ne s'exécute jamais deux fois par erreur.
- **« Plafond quotidien de la configuration atteint »** : relevez le plafond,
  ou cherchez la scène qui envoie trop souvent.

## Limites

- Les messages passent par les serveurs de LlamaLab et de Google : il faut
  Internet des deux côtés, et ils ne sont **pas chiffrés de bout en bout**
  (avertissement de LlamaLab lui-même). N'y mettez pas de secrets.
- 2 Ko au plus par message. LlamaLab ne publie pas d'autre limite ; Google peut
  limiter les messages de priorité Haute. Automate peut livrer un message deux
  fois.
- Envoi seulement : un flux ne peut pas répondre à Gladys par cette intégration.
- Non affiliée à LlamaLab. Automate est une marque de LlamaLab.

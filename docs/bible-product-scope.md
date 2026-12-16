# Escopo do produto Biblos

## Incluído

- Textos : **Segond 21** (`s21`) et **Haïtienne 1998** (`ht98`)
- **TSKE** (références croisées) — cânon protestante (66 livros)
- Audio S21, marques locales, partage verset, historique de lecture local
- **Diksyonè Kreyòl Vilsen** (só `ht98`) — pressão longa numa palavra → definição; ver [bible-study.md](./bible-study.md#dicionário-kreyòl-ht98)

## Backlog (não incluído)

- **Refs cruzadas deuterocanônicas** (Tobie, Sagesse, …) — ideia mapeada em [bible-study.md](./bible-study.md#backlog-ideia--refs-cruzadas-deuterocanônicas); exige fonte aparte do TSKe e wiring só com texto DC (HT98)

## Retiré du dépôt

- CMS Notion, onglets Accueil / Profil
- APIs : `catalog`, `notifications`, `description-sync`, `youversion` (le texte S21 vient des assets statiques `/bible/s21`, web et APK)
- APIs actuelles : `bible-audio` (catalogue audio), `bible-study` (IA)

## Données

Données utilisateur : `localStorage`, synchronisées dans Firestore (`users/{uid}/…`) quand le compte est connecté. Jamais de textes bibliques dans le cloud.

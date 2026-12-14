#!/usr/bin/env node
/* ==========================================================================
   build.mjs — génère les pages HTML du site (FR à la racine, EN dans /en/)
   --------------------------------------------------------------------------
   Usage :  node build.mjs                  (les trous « ??…?? » restent visibles, suivis d'un astérisque)
            node build.mjs --masquer-trous  (ce qui reste à préciser n'est pas affiché)
   Entrées : content/accueil.md, content/projets/*.md,
             templates/accueil.html, templates/projets.html, templates/projet.html
   Sorties : index.html (accueil), projets.html (tous les projets), a-propos.html,
             <slug>.html (une page par projet), les mêmes dans en/,
             sitemap.xml, robots.txt, llms.txt (référencement)
   Aucune dépendance : Node 18 ou plus suffit.

   Fiche projet (content/projets/<slug>.md), version « B4 » :
     titre, titre_en     nom du projet (le même partout)
     detail, detail_en   la ligne de détail, en petit : lieu, année, « avec telle agence »
     domaine             expositions | architecture | espace-public | objets | ateliers
                         (ateliers : « detail » commence par la nature de la page, atelier, conférence
                         ou table ronde ; workshop, talk ou round table en anglais)
     ordre               place dans « tous les projets » (et dans les listes de l'accueil)
     une: oui            à la une : dans la liste « projets » de l'accueil
     liste: non          page gardée en ligne mais absente des listes
     apercu              vignette 3:2 (sinon la première photo, entière)
     annee, agence, auteurs, avec, description(_en)   référencement
     page: non + lien    pas de page : la ligne renvoie vers un site extérieur
     anciennes_pages     anciennes adresses redirigées vers cette page
     suivant             page suivante (seulement pour les pages hors liste)
     images              une photo par ligne ; elles s'affichent toujours entières
     video               adresse de la vidéo : la photo y mène (conférences)
   Sections : « ## fr », « ## en » (texte), « ## faits fr », « ## faits en »
   (renseignements, une ligne « - Intitulé : valeur »), « ## photos fr », « ## photos en »
   (description de chaque photo). « ??texte?? » marque ce qui reste à préciser.
   ========================================================================== */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RACINE = path.dirname(fileURLToPath(import.meta.url));
const SITE = 'https://www.jimenazuniga.com/';
const LANGUES = ['fr', 'en'];
const MASQUER_TROUS = process.argv.includes('--masquer-trous');

// Domaines : l'ordre est celui des filtres de « tous les projets »
const DOMAINES = ['expositions', 'architecture', 'espace-public', 'objets', 'ateliers'];

// Textes fixes de l'interface, par langue
const TEXTES = {
  fr: {
    projets: 'projets',
    tous_les_projets: 'tous les projets',
    a_propos: 'à propos',
    a_propos_titre: 'À propos',
    en_cours: 'news',
    retour: 'retour',
    suivant: { projet: 'projet suivant', atelier: 'atelier suivant', 'conférence': 'conférence suivante', 'table ronde': 'table ronde suivante', autre: 'suivant' },
    filtres: { '': 'tous', expositions: 'expositions', architecture: 'architecture et intérieurs', 'espace-public': 'espace public', objets: 'objets et installations', ateliers: 'ateliers et conférences' },
    aria_filtres: 'Filtrer par domaine',
    aria_halo: "Allumer ou éteindre l'écran",
    precedent_aria: 'image précédente',
    suivant_aria: 'image suivante',
    contact: 'Contact',
    a_preciser: 'À préciser',
  },
  en: {
    projets: 'projects',
    tous_les_projets: 'all projects',
    a_propos: 'about',
    a_propos_titre: 'About',
    en_cours: 'news',
    retour: 'back',
    suivant: { projet: 'next project', workshop: 'next workshop', talk: 'next talk', 'round table': 'next round table', autre: 'next' },
    filtres: { '': 'all', expositions: 'exhibitions', architecture: 'architecture & interiors', 'espace-public': 'public space', objets: 'objects & installations', ateliers: 'workshops & talks' },
    aria_filtres: 'Filter by field',
    aria_halo: 'Switch the screen on or off',
    precedent_aria: 'previous image',
    suivant_aria: 'next image',
    contact: 'Contact',
    a_preciser: 'To be confirmed',
  },
};

// Largeur d'affichage des photos (attribut sizes) : sept douzièmes de l'écran, toute la largeur sur téléphone
const TAILLE_PHOTO = '(max-width: 699px) 100vw, 58vw';
const VARIANTES = [800, 1600]; // images/<nom>-800.jpg, images/<nom>-1600.jpg

let avertissements = 0;
function avertir(message) {
  avertissements++;
  console.warn('⚠ ' + message);
}

/* --- Lecture des fichiers .md --------------------------------------------
   Format : un en-tête entre deux lignes « --- » (lignes « clé: valeur » et
   listes « - élément »), puis des sections « ## titre ». */
function lireFichier(chemin) {
  const brut = fs.readFileSync(chemin, 'utf8').replace(/\r\n/g, '\n');
  const m = brut.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${chemin} : en-tête « --- » manquant`);

  const meta = {};
  let listeEnCours = null;
  for (const ligne of m[1].split('\n')) {
    if (!ligne.trim() || ligne.trim().startsWith('#')) continue;
    const element = ligne.match(/^\s+-\s+(.*)$/);
    if (element && listeEnCours) {
      meta[listeEnCours].push(element[1].trim());
      continue;
    }
    const paire = ligne.match(/^([\w-]+):\s*(.*)$/);
    if (!paire) throw new Error(`${chemin} : ligne incomprise « ${ligne} »`);
    const [, cle, valeur] = paire;
    if (valeur === '') {
      meta[cle] = [];
      listeEnCours = cle;
    } else {
      meta[cle] = valeur.trim();
      listeEnCours = null;
    }
  }

  const sections = {};
  let titre = null;
  for (const ligne of m[2].split('\n')) {
    const h = ligne.match(/^##\s+(.*)$/);
    if (h) {
      titre = h[1].trim().toLowerCase();
      sections[titre] = [];
    } else if (titre) {
      sections[titre].push(ligne);
    }
  }
  for (const cle of Object.keys(sections)) sections[cle] = sections[cle].join('\n').trim();
  return { meta, sections };
}

/* --- Ce qui reste à préciser -----------------------------------------------
   « ??texte?? » dans une fiche = un trou : un rôle, une année, un texte que
   Jimena doit encore donner. Affiché tel quel, suivi d'un astérisque ; jamais
   repris dans le référencement. Avec --masquer-trous, il n'est pas affiché. */
const TROU = /\?\?([^?]+)\?\?/g;
const aDesTrous = (texte = '') => /\?\?[^?]+\?\?/.test(texte);

function sansTrous(texte = '') {
  return texte
    .replace(/[ \t]*\?\?[^?]+\?\?/g, '')
    .replace(/[ \t]*,([ \t]*[.:;])/g, '$1')
    .replace(/[ \t]*,[ \t]*$/gm, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

/* --- Texte → HTML ---------------------------------------------------------
   [texte](url) devient un lien (dans un nouvel onglet s'il sort du site) ;
   un retour à la ligne devient <br> ; une ligne vide devient <br><br> ;
   « // » coupe une ligne à l'intérieur d'un renseignement. */
// « &nbsp; » (espace insécable) est conservé tel quel dans les textes
function echapper(texte) {
  return String(texte).replace(/&(?!nbsp;)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function echapperAttribut(texte) {
  return echapper(texte).replace(/"/g, '&quot;');
}

function texteEnHtml(texte = '', lang = 'fr') {
  return echapper(MASQUER_TROUS ? sansTrous(texte) : texte)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, url) => {
      const externe = /^(https?:)?\/\//.test(url);
      return `<a href="${url.replace(/"/g, '&quot;')}"${externe ? ' target="_blank" rel="noopener"' : ''} class="lien-texte">${t}</a>`;
    })
    .replace(TROU, (_, t) => `<span class="a-preciser" title="${TEXTES[lang].a_preciser}">${t}</span>`)
    .replace(/ \/\/ /g, '<br>')
    .replace(/\n/g, '<br>');
}

/* --- Images ----------------------------------------------------------------
   Lit la largeur d'un JPEG (sans dépendance) pour construire le srcset. */
function dimensionsJpeg(chemin) {
  const d = fs.readFileSync(chemin);
  let i = 2;
  while (i < d.length) {
    if (d[i] !== 0xff) { i++; continue; }
    const marqueur = d[i + 1];
    const longueur = d.readUInt16BE(i + 2);
    if (marqueur >= 0xc0 && marqueur <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marqueur)) {
      return { hauteur: d.readUInt16BE(i + 5), largeur: d.readUInt16BE(i + 7) };
    }
    i += 2 + longueur;
  }
  return null;
}
const largeurJpeg = (chemin) => dimensionsJpeg(chemin)?.largeur ?? null;

// Attributs width et height d'une image (la place est réservée avant son chargement)
function attributsTaille(nom) {
  const chemin = path.join(RACINE, 'images', nom);
  const d = /\.jpe?g$/i.test(nom) && fs.existsSync(chemin) ? dimensionsJpeg(chemin) : null;
  return d ? ` width="${d.largeur}" height="${d.hauteur}"` : '';
}

function verifierImage(nom, contexte) {
  if (!fs.existsSync(path.join(RACINE, 'images', nom))) avertir(`${contexte} : image introuvable images/${nom}`);
}

function balisesSrcset(nom, racine) {
  const base = nom.replace(/\.jpe?g$/i, '');
  if (base === nom) return '';
  const candidats = [];
  for (const largeur of VARIANTES) {
    const variante = `${base}-${largeur}.jpg`;
    if (fs.existsSync(path.join(RACINE, 'images', variante))) candidats.push(`${racine}images/${variante} ${largeur}w`);
  }
  if (!candidats.length) return '';
  const largeur = largeurJpeg(path.join(RACINE, 'images', nom));
  if (largeur) candidats.push(`${racine}images/${nom} ${largeur}w`);
  return ` srcset="${candidats.join(', ')}"`;
}

// Version légère d'une photo (800 px) si elle existe : pour les vignettes sans fichier « apercu »
function petiteImage(nom) {
  const petite = nom.replace(/\.jpe?g$/i, '') + '-800.jpg';
  return fs.existsSync(path.join(RACINE, 'images', petite)) ? petite : nom;
}

/* --- Chargement du contenu ----------------------------------------------- */
const accueil = lireFichier(path.join(RACINE, 'content', 'accueil.md'));

/* Renseignements (sections « ## faits fr » et « ## faits en »), une ligne par
   renseignement :  - Intitulé : valeur   (la valeur accepte liens et « ??…?? ») ;
   un lien seul, sans intitulé, occupe toute la ligne :  - [voir la vidéo](https://…) */
function lireFaits(texte, contexte) {
  const faits = [];
  for (const ligne of (texte || '').split('\n')) {
    if (!ligne.trim()) continue;
    const m = ligne.match(/^\s*-\s*(.+?)\s*:\s+(.+)$/);
    const seul = ligne.match(/^\s*-\s*(\[.+\]\(.+\))\s*$/); // un lien seul, sans intitulé (« voir la vidéo »)
    if (m && !seul) faits.push({ intitule: m[1].trim(), valeur: m[2].trim() });
    else if (seul) faits.push({ intitule: '', valeur: seul[1] });
    else avertir(`${contexte} : renseignement incompris « ${ligne.trim()} »`);
  }
  return faits;
}

// Les intitulés des renseignements s'affichent sans majuscule, comme les autres mots de structure du site
// (« retour », « projets », les filtres) : la majuscule est réservée aux noms propres et aux titres de projets.
// Une fiche peut écrire « Lieu » ou « lieu » : la page affiche « lieu ».
const enMinuscule = (texte) => texte.charAt(0).toLowerCase() + texte.slice(1);

const dossierProjets = path.join(RACINE, 'content', 'projets');
const projets = fs.readdirSync(dossierProjets)
  .filter((f) => f.endsWith('.md'))
  .map((f) => {
    const { meta, sections } = lireFichier(path.join(dossierProjets, f));
    const slug = f.replace(/\.md$/, '');
    return {
      slug,
      ...meta,
      aUnePage: meta.page !== 'non',
      listee: meta.liste !== 'non',
      aLaUne: meta.une === 'oui',
      sections,
      // (une ancienne ligne « fichier | largeur | plein » est acceptée : seul le nom du fichier compte)
      images: (meta.images || []).map((ligne) => ({ fichier: ligne.split('|')[0].trim() })),
      faits: Object.fromEntries(LANGUES.map((lang) => [lang, lireFaits(sections[`faits ${lang}`], `${slug} (faits ${lang})`)])),
    };
  })
  .sort((a, b) => (Number(a.ordre) || 999) - (Number(b.ordre) || 999) || a.slug.localeCompare(b.slug));
const parSlug = Object.fromEntries(projets.map((p) => [p.slug, p]));
const listes = projets.filter((p) => p.listee); // l'ordre de « tous les projets »

/* Descriptions des photos (attribut alt : accessibilité et Google Images).
   Sections « ## photos fr » et « ## photos en » d'une fiche projet, une ligne
   par photo :  - nom-du-fichier.jpg : description
   Sans description, l'image reprend le titre du projet.
   Depuis la version B4, aucune légende n'est affichée : ces descriptions en tiennent lieu. */
function lireDescriptions(texte) {
  const descriptions = {};
  for (const ligne of (texte || '').split('\n')) {
    const m = ligne.match(/^\s*-\s*([^\s:]+)\s*:\s*(.+)$/);
    if (m) descriptions[m[1]] = m[2].trim();
  }
  return descriptions;
}
for (const p of projets) {
  p.descriptions = {};
  for (const lang of LANGUES) {
    p.descriptions[lang] = lireDescriptions(p.sections[`photos ${lang}`]);
    for (const fichier of Object.keys(p.descriptions[lang])) {
      if (!p.images.some((img) => img.fichier === fichier)) avertir(`${p.slug} : description « photos ${lang} » pour une image absente de la liste (${fichier})`);
    }
  }
}
const altImage = (p, fichier, lang) => p.descriptions[lang][fichier] || traduit(p, 'titre', lang);

// La suite : les projets entre eux, les ateliers entre eux, dans l'ordre de la liste (et retour au premier)
function pageSuivante(p) {
  if (!p.listee) return p.suivant ? parSlug[p.suivant] : null;
  const atelier = p.domaine === 'ateliers';
  const serie = listes.filter((x) => x.aUnePage && (x.domaine === 'ateliers') === atelier);
  return serie.length > 1 ? serie[(serie.indexOf(p) + 1) % serie.length] : null;
}

// Le mot du lien « suivant » dit ce qu'est la page suivante : un projet, ou, dans le domaine
// « ateliers », ce qu'annonce le début de sa ligne de détail (atelier, conférence, table ronde…)
function motSuivant(p, lang) {
  const mots = TEXTES[lang].suivant;
  if (p.domaine !== 'ateliers') return mots.projet;
  const nature = (traduit(p, 'detail', lang) || '').split(',')[0].trim().toLowerCase();
  return mots[nature] || mots.autre;
}

// Vérifications
for (const p of projets) {
  if (p.listee && !DOMAINES.includes(p.domaine)) avertir(`${p.slug} : domaine « ${p.domaine} » inconnu (${DOMAINES.join(', ')})`);
  if (p.listee && !p.ordre) avertir(`${p.slug} : « ordre » manquant`);
  if (p.listee && !p.detail) avertir(`${p.slug} : ligne de détail (« detail ») manquante`);
  if (p.apercu) verifierImage(p.apercu, p.slug);
  if (!p.aUnePage) {
    if (!p.lien) avertir(`${p.slug} : ni page ni lien`);
    if (!p.apercu) avertir(`${p.slug} : pas de vignette (« apercu »)`);
    continue;
  }
  if (!p.images.length) avertir(`${p.slug} : aucune image`);
  p.images.forEach((img) => verifierImage(img.fichier, p.slug));
  if (p.suivant && !parSlug[p.suivant]?.aUnePage) avertir(`${p.slug} : page suivante « ${p.suivant} » introuvable`);
  for (const lang of LANGUES) if (!p.sections[lang]) avertir(`${p.slug} : section « ## ${lang} » manquante`);
  if (p.faits.fr.length !== p.faits.en.length) avertir(`${p.slug} : « faits fr » et « faits en » n'ont pas le même nombre de lignes`);
}

/* --- Éléments partagés ----------------------------------------------------- */
const ecrits = new Set();

function remplir(modele, valeurs) {
  return modele.replace(/\{\{(\w+)\}\}/g, (_, cle) => {
    if (!(cle in valeurs)) throw new Error(`Valeur manquante pour {{${cle}}}`);
    return valeurs[cle];
  });
}

function ecrire(relatif, contenu) {
  const cible = path.join(RACINE, relatif);
  fs.mkdirSync(path.dirname(cible), { recursive: true });
  fs.writeFileSync(cible, contenu);
  ecrits.add(path.normalize(relatif));
}

const gabarit = (nom) => fs.readFileSync(path.join(RACINE, 'templates', nom), 'utf8');

// <link rel="alternate" hreflang> : même page dans les deux langues
function liensLangues(fichier) {
  const url = (lang) => SITE + (lang === 'en' ? 'en/' : '') + (fichier === 'index.html' ? '' : fichier);
  return [
    `  <link rel="alternate" hreflang="fr" href="${url('fr')}">`,
    `  <link rel="alternate" hreflang="en" href="${url('en')}">`,
    `  <link rel="alternate" hreflang="x-default" href="${url('fr')}">`,
  ].join('\n');
}

// Sélecteur « fr/en » : vrais liens vers la page équivalente
function selecteurLangue(fichier, lang) {
  const versFr = lang === 'fr' ? fichier : `../${fichier}`;
  const versEn = lang === 'en' ? fichier : `en/${fichier}`;
  const classe = (l) => (l === lang ? ' class="langue-active" aria-current="page"' : '');
  return `<a href="${versFr}" lang="fr" hreflang="fr"${classe('fr')}>fr</a>` +
    `<span>/</span>` +
    `<a href="${versEn}" lang="en" hreflang="en"${classe('en')}>en</a>`;
}

const traduit = (p, cle, lang) => (lang === 'en' && p[`${cle}_en`]) || p[cle];

// Renseignements → <dl> (une rangée par renseignement)
function faitsEnHtml(faits, lang, retrait = '      ') {
  return faits
    .filter((f) => !MASQUER_TROUS || sansTrous(f.valeur))
    .map((f) => f.intitule
      ? `${retrait}  <div><dt>${echapper(enMinuscule(f.intitule))}</dt><dd>${texteEnHtml(f.valeur, lang)}</dd></div>`
      : `${retrait}  <div class="faits__seul"><dd>${texteEnHtml(f.valeur, lang)}</dd></div>`)
    .join('\n');
}

// Une ligne de liste : le nom en grand, la ligne de détail en petit
function ligneListe(p, lang, { apercu = false, vignette = '' } = {}) {
  const nom = `<span class="nom">${echapper(traduit(p, 'titre', lang))}</span>`;
  const detail = p.detail ? `<span class="detail">${echapper(traduit(p, 'detail', lang))}</span>` : '';
  const cible = p.aUnePage ? ` href="${p.slug}.html"` : ` href="${echapperAttribut(p.lien)}" target="_blank" rel="noopener"`;
  return `<a${cible} class="lien-liste"${apercu ? ` data-apercu="${p.slug}"` : ''}>${vignette}${nom}${detail}</a>`;
}

// Vignette d'un projet : son fichier « apercu » (3:2), sinon sa première photo, entière
const imageApercu = (p) => p.apercu || (p.images[0] ? petiteImage(p.images[0].fichier) : null);

/* --- Référencement (invisible à l'écran) ----------------------------------
   Description, aperçus de partage (Open Graph), données structurées
   schema.org (JSON-LD), sitemap.xml, robots.txt et llms.txt.
   Règle : on ne présente jamais Jimena comme autrice d'un projet d'agence ;
   la page dit qui a conçu la lumière (« agence ») et quel a été son rôle. */
const A = accueil.meta;
const NOM = A.nom || 'Jimena Zúñiga';
const LINKEDIN = typeof A.linkedin === 'string' ? A.linkedin : '';
// Titre d'onglet et d'aperçu de partage : « Jimena Zúñiga – Conceptrice lumière »,
// précédé du nom de la page sur les pages intérieures
const JIMENA = { '@type': 'Person', '@id': `${SITE}#jimena`, name: NOM }; // référence à sa fiche
const titreSite = (lang) => `${NOM} – ${lang === 'en' ? A.metier_en : A.metier}`;
const metier = (lang) => (lang === 'en' ? A.metier_en : A.metier).toLowerCase();
// « Jimena Zúñiga, Victor Mauro » → personnes schema.org (Jimena = sa fiche)
const personnes = (liste = '') => liste.split(',').map((n) => n.trim()).filter(Boolean)
  .map((nom) => (nom === NOM ? JIMENA : { '@type': 'Person', name: nom }));
const urlPage = (fichier, lang) => SITE + (lang === 'en' ? 'en/' : '') + (fichier === 'index.html' ? '' : fichier);

// Texte brut à partir du Markdown (liens, retours à la ligne, &nbsp;) ; sans ce qui reste à préciser
function texteBrut(texte = '') {
  return sansTrous(texte)
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/&nbsp;/g, ' ')
    .replace(/ \/\/ /g, ', ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Description : champ « description » du .md, sinon début du texte (≈ 160 caractères)
function resumer(texte, max = 160) {
  const brut = texteBrut(texte);
  if (brut.length <= max) return brut;
  const phrases = brut.match(/[^.!?]+[.!?]+/g) || [];
  let resultat = '';
  for (const phrase of phrases) {
    if ((resultat + phrase).length > max) break;
    resultat += phrase;
  }
  if (resultat.trim().length >= 80) return resultat.trim();
  return brut.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}

function urlImage(nom) {
  const base = nom.replace(/\.jpe?g$/i, '');
  const grande = `${base}-1600.jpg`;
  return SITE + 'images/' + (base !== nom && fs.existsSync(path.join(RACINE, 'images', grande)) ? grande : nom);
}

function jsonLd(objet) {
  return `  <script type="application/ld+json">\n${JSON.stringify(objet, null, 2).replace(/</g, '\\u003c').replace(/^/gm, '  ')}\n  </script>`;
}

// Balises <head> : description, canonical, Open Graph, Twitter, JSON-LD
function balisesSeo({ lang, fichier, titre, description, image, donnees }) {
  const url = urlPage(fichier, lang);
  const attr = echapperAttribut;
  return [
    `  <meta name="description" content="${attr(description)}">`,
    `  <link rel="canonical" href="${url}">`,
    `  <meta property="og:type" content="website">`,
    `  <meta property="og:site_name" content="${attr(NOM)}">`,
    `  <meta property="og:title" content="${attr(titre)}">`,
    `  <meta property="og:description" content="${attr(description)}">`,
    `  <meta property="og:url" content="${url}">`,
    `  <meta property="og:image" content="${image}">`,
    `  <meta property="og:locale" content="${lang === 'fr' ? 'fr_FR' : 'en_US'}">`,
    `  <meta property="og:locale:alternate" content="${lang === 'fr' ? 'en_US' : 'fr_FR'}">`,
    `  <meta name="twitter:card" content="summary_large_image">`,
    `  <meta name="twitter:title" content="${attr(titre)}">`,
    jsonLd(donnees),
  ].join('\n');
}

const SITE_WEB = { '@type': 'WebSite', '@id': `${SITE}#site`, url: SITE, name: NOM, inLanguage: ['fr', 'en'], author: JIMENA };

const lignesAdresse = () => (accueil.sections.adresse || '').split('\n').map((l) => l.trim()).filter(Boolean);

function personne(lang) {
  const lignes = lignesAdresse();
  const ville = (lignes[lignes.length - 1] || '').match(/^(\d{5})\s+(.+)$/);
  return {
    '@type': 'Person',
    '@id': `${SITE}#jimena`,
    name: NOM,
    alternateName: NOM.normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
    jobTitle: lang === 'en' ? A.metier_en : A.metier,
    description: texteBrut(accueil.sections[`description ${lang}`]),
    url: urlPage('index.html', lang),
    image: urlImage(A.image_partage),
    email: `mailto:${A.email}`,
    telephone: A.telephone.replace(/\s/g, ''),
    address: {
      '@type': 'PostalAddress',
      ...(lignes.length >= 2 && ville ? { streetAddress: lignes[lignes.length - 2], postalCode: ville[1], addressLocality: ville[2] } : {}),
      addressCountry: 'FR',
    },
    sameAs: [A.instagram, LINKEDIN].filter(Boolean),
    knowsAbout: (lang === 'en' ? A.domaines_en : A.domaines) || [],
    alumniOf: (A.formations || []).map((nom) => ({ '@type': 'EducationalOrganization', name: nom })),
  };
}

function descriptionProjet(p, lang) {
  const description = (lang === 'en' && p.description_en) || p.description || resumer(p.sections[lang]);
  if (!description) avertir(`${p.slug} : pas de description (${lang}) : texte à écrire, ou champ « description »`);
  return description || `${traduit(p, 'titre', lang)}, ${traduit(p, 'detail', lang) || ''}`;
}

/* --- Accueil ---------------------------------------------------------------
   Huit points fixes : nom et métier, projets, fr/en, à propos, instagram,
   en cours, ateliers et conférences, contact. Les listes sont écrites dans la page. */
function construireAccueil(lang) {
  const racine = lang === 'fr' ? '' : '../';
  const a = accueil.meta;
  const T = TEXTES[lang];

  const aLaUne = listes.filter((p) => p.aLaUne);
  const ateliers = listes.filter((p) => p.domaine === 'ateliers');
  const listeProjets = aLaUne.map((p) => ligneListe(p, lang, { apercu: true })).join('') +
    `<a href="projets.html" class="lien-liste lien-liste--tous">${T.tous_les_projets}</a>`;
  const listeAteliers = ateliers.map((p) => ligneListe(p, lang, { apercu: true })).join('');

  // Aperçus : un tiers de l'écran, à trois hauteurs en alternance ; projets à gauche, ateliers à droite
  const hauteurs = ['haut', 'centre', 'bas'];
  const apercus = [[aLaUne, 'gauche'], [ateliers, 'droite']]
    .flatMap(([liste, cote]) => liste.map((p, i) => ({ id: p.slug, image: imageApercu(p), position: `${hauteurs[i % 3]}-${cote}` })))
    .filter((x) => x.image)
    .map((x) => `  <img src="${racine}images/${x.image}"${attributsTaille(x.image)} alt="" id="apercu-${x.id}" class="apercu apercu--${x.position}" loading="lazy">`)
    .join('\n');

  const adresse = lignesAdresse().join(', ');
  const contact = [
    `<a href="mailto:${a.email}">${echapper(a.email)}</a>`,
    `<a href="tel:${a.telephone.replace(/\s/g, '')}">${echapper(a.telephone)}</a>`,
    `<a href="${echapperAttribut(a.adresse_lien)}" target="_blank" rel="noopener">${echapper(adresse)}</a>`,
    ...(LINKEDIN ? [`<a href="${echapperAttribut(LINKEDIN)}" target="_blank" rel="noopener">linkedin</a>`] : []),
  ].join('');

  // News (« en cours ») : la première ligne est le titre, la suite le détail ; le tout en grande taille (css)
  const brutEnCours = accueil.sections[`en cours ${lang}`] || '';
  const [premiere, ...suite] = (MASQUER_TROUS ? sansTrous(brutEnCours) : brutEnCours).split('\n').filter((l) => l.trim());
  const enCours = premiere
    ? `<span class="nom">${texteEnHtml(premiere, lang)}</span>` + (suite.length ? `<span class="detail">${texteEnHtml(suite.join('\n'), lang)}</span>` : '')
    : '';
  if (!premiere && !MASQUER_TROUS) avertir(`accueil : section « ## en cours ${lang} » vide (le mot « ${T.en_cours} » est masqué)`);

  const html = remplir(gabarit('accueil.html'), {
    lang,
    racine,
    titre: echapper(titreSite(lang)),
    liens_langues: liensLangues('index.html'),
    seo: balisesSeo({
      lang,
      fichier: 'index.html',
      titre: titreSite(lang),
      description: texteBrut(accueil.sections[`description ${lang}`]),
      image: urlImage(a.image_partage),
      donnees: {
        '@context': 'https://schema.org',
        '@graph': [SITE_WEB, personne(lang), {
          '@type': 'WebPage',
          '@id': urlPage('index.html', lang),
          url: urlPage('index.html', lang),
          name: titreSite(lang),
          inLanguage: lang,
          isPartOf: { '@id': `${SITE}#site` },
          about: { '@id': `${SITE}#jimena` },
        }],
      },
    }),
    aria_halo: T.aria_halo,
    metier: echapper(metier(lang)),
    accroche: texteEnHtml(accueil.sections[`accroche ${lang}`], lang),
    libelle_projets: T.projets,
    liste_projets: listeProjets,
    libelle_a_propos: T.a_propos,
    libelle_en_cours: T.en_cours,
    en_cours: enCours,
    en_cours_masque: enCours ? '' : ' hidden',
    libelle_ateliers: echapper(T.filtres.ateliers),
    liste_ateliers: listeAteliers,
    selecteur_langue: selecteurLangue('index.html', lang),
    contact,
    instagram: echapperAttribut(a.instagram),
    apercus,
  });
  ecrire(`${lang === 'fr' ? '' : 'en/'}index.html`, html);
}

/* --- Tous les projets (projets.html) -----------------------------------------
   Une seule liste, dans l'ordre des fiches ; « tous » et cinq domaines en filtre.
   Chaque projet est relié par un lien ordinaire. */
function construireIndex(lang) {
  const racine = lang === 'fr' ? '' : '../';
  const T = TEXTES[lang];
  const fichier = 'projets.html';
  const titre = `${T.tous_les_projets.replace(/^./, (c) => c.toUpperCase())} | ${titreSite(lang)}`;
  const description = texteBrut(accueil.sections[`description projets ${lang}`]);

  const filtres = ['', ...DOMAINES]
    .map((d) => `<a href="#${d || 'tous'}" data-filtre="${d}"${d ? '' : ' aria-current="true"'}>${echapper(T.filtres[d])}</a>`)
    .join('');
  const liste = listes.map((p) => {
    const image = imageApercu(p);
    const vignette = image ? `<img src="${racine}images/${image}"${attributsTaille(image)} alt="" class="vignette" loading="lazy">` : '';
    return `        <li data-domaine="${p.domaine}">${ligneListe(p, lang, { vignette })}</li>`;
  }).join('\n');

  const html = remplir(gabarit('projets.html'), {
    lang,
    racine,
    titre: T.tous_les_projets,
    titre_onglet: echapper(titre),
    liens_langues: liensLangues(fichier),
    seo: balisesSeo({
      lang,
      fichier,
      titre,
      description,
      image: urlImage(A.image_partage),
      donnees: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        '@id': urlPage(fichier, lang),
        url: urlPage(fichier, lang),
        name: T.tous_les_projets,
        description,
        inLanguage: lang,
        isPartOf: SITE_WEB,
        about: JIMENA,
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: listes.length,
          itemListElement: listes.map((p, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: traduit(p, 'titre', lang),
            url: p.aUnePage ? urlPage(`${p.slug}.html`, lang) : p.lien,
          })),
        },
      },
    }),
    aria_filtres: T.aria_filtres,
    filtres,
    liste,
    libelle_retour: T.retour,
    selecteur_langue: selecteurLangue(fichier, lang),
  });
  ecrire(`${lang === 'fr' ? '' : 'en/'}${fichier}`, html);
}

/* --- Pages projet ------------------------------------------------------------
   Fiche contre le bord gauche (titre, ligne de détail, texte, renseignements),
   photos entières contre le haut et le bord droit. */
function baliseDiapo(fichier, alt, racine, video) {
  const srcset = balisesSrcset(fichier, racine);
  const image = `<img src="${racine}images/${fichier}"${srcset}${srcset ? ` sizes="${TAILLE_PHOTO}"` : ''} alt="${echapperAttribut(alt)}" class="visuel">`;
  // Page de conférence : la photo ouvre la vidéo (nouvel onglet)
  const contenu = video ? `<a href="${echapperAttribut(video)}" target="_blank" rel="noopener" class="diaporama__video">${image}</a>` : image;
  return `        <div class="diaporama__diapo">${contenu}</div>`;
}

function construireProjet(p, lang) {
  const racine = lang === 'fr' ? '' : '../';
  const T = TEXTES[lang];
  const titre = echapper(traduit(p, 'titre', lang));
  const fichier = `${p.slug}.html`;
  const titreOnglet = `${traduit(p, 'titre', lang)} | ${titreSite(lang)}`;
  const description = descriptionProjet(p, lang);

  const texte = texteEnHtml(p.sections[lang] || '', lang);
  const faits = faitsEnHtml(p.faits[lang], lang);
  const fiche = [
    p.detail ? `      <p class="fiche__detail">${echapper(traduit(p, 'detail', lang))}</p>` : '',
    texte ? `      <p class="fiche__texte">${texte}</p>` : '',
    faits ? `      <dl class="faits">\n${faits}\n      </dl>` : '',
  ].filter(Boolean).join('\n');

  const plusieurs = p.images.length > 1;
  const commandes = plusieurs ? [
    `      <div class="diaporama__fleche diaporama__fleche--precedent" role="button" tabindex="0" aria-label="${T.precedent_aria}"></div>`,
    `      <div class="diaporama__fleche diaporama__fleche--suivant" role="button" tabindex="0" aria-label="${T.suivant_aria}"></div>`,
    `      <button type="button" class="libelle diaporama__compteur" aria-label="${T.suivant_aria}">1/${p.images.length}</button>`,
  ].join('\n') : '';

  const suivante = pageSuivante(p);
  const lienSuivant = suivante
    ? `    <a href="${suivante.slug}.html" class="libelle lien-suivant"><span class="lien-suivant__mot">${motSuivant(suivante, lang)}</span><span class="lien-suivant__nom">${echapper(traduit(suivante, 'titre', lang))}</span></a>`
    : '';

  // De quoi parle la page : un projet (sans auteur déclaré, sauf indication de la fiche) ;
  // un projet d'agence : l'agence en a conçu la lumière, Jimena y a contribué ;
  // une page d'expérience en agence (hors liste, sans domaine) : l'agence.
  const sujet = !p.domaine
    ? { '@type': 'Organization', name: p.titre }
    : {
      '@type': 'CreativeWork',
      name: traduit(p, 'titre', lang),
      ...(p.annee ? { dateCreated: p.annee } : {}),
      ...(p.agence ? { creator: { '@type': 'Organization', name: p.agence }, contributor: [JIMENA] } : {}),
      ...(p.auteurs ? { creator: personnes(p.auteurs) } : {}),
      ...(p.avec ? { contributor: personnes(p.avec) } : {}),
    };

  const html = remplir(gabarit('projet.html'), {
    lang,
    racine,
    source: `content/projets/${p.slug}.md`,
    titre,
    titre_onglet: echapper(titreOnglet),
    liens_langues: liensLangues(fichier),
    seo: balisesSeo({
      lang,
      fichier,
      titre: titreOnglet,
      description,
      image: urlImage(p.images[0].fichier),
      donnees: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        '@id': urlPage(fichier, lang),
        url: urlPage(fichier, lang),
        name: traduit(p, 'titre', lang),
        description,
        inLanguage: lang,
        isPartOf: SITE_WEB,
        primaryImageOfPage: urlImage(p.images[0].fichier),
        about: sujet,
      },
    }),
    fiche,
    options_diaporama: plusieurs && p.diaporama !== 'fixe' ? ' data-auto data-delai="5000"' : '',
    diapos: p.images.map((img) => baliseDiapo(img.fichier, altImage(p, img.fichier, lang), racine, p.video)).join('\n'),
    commandes_diaporama: commandes,
    libelle_retour: T.retour,
    lien_suivant: lienSuivant,
    selecteur_langue: selecteurLangue(fichier, lang),
  });
  ecrire(`${lang === 'fr' ? '' : 'en/'}${fichier}`, html);
}

/* --- À propos (a-propos.html) : le gabarit d'une page projet ---------------------
   Texte « ## a propos fr/en », renseignements « ## faits fr/en » de content/accueil.md,
   puis le contact (tiré de l'en-tête), et une photo. */
function construireAPropos(lang) {
  const racine = lang === 'fr' ? '' : '../';
  const T = TEXTES[lang];
  const a = accueil.meta;
  const fichier = 'a-propos.html';
  const titreOnglet = `${T.a_propos_titre} | ${titreSite(lang)}`;
  const description = texteBrut(accueil.sections[`description a propos ${lang}`]) || resumer(accueil.sections[`a propos ${lang}`]);

  const contact = [
    `<a href="mailto:${a.email}" class="lien-texte">${echapper(a.email)}</a>`,
    `<a href="tel:${a.telephone.replace(/\s/g, '')}" class="lien-texte">${echapper(a.telephone)}</a>`,
    `<a href="${echapperAttribut(a.adresse_lien)}" target="_blank" rel="noopener" class="lien-texte">${echapper(lignesAdresse().join(', '))}</a>`,
    `<a href="${echapperAttribut(a.instagram)}" target="_blank" rel="noopener" class="lien-texte">instagram</a>`,
    ...(LINKEDIN ? [`<a href="${echapperAttribut(LINKEDIN)}" target="_blank" rel="noopener" class="lien-texte">linkedin</a>`] : []),
  ].join('<br>');
  // Le contact d'abord, une ligne blanche, puis « avec et pour » ; intitulés en minuscules
  const faits = [
    `        <div class="faits__contact"><dt>${T.contact.toLowerCase()}</dt><dd>${contact}</dd></div>`,
    faitsEnHtml(lireFaits(accueil.sections[`faits ${lang}`], `accueil (faits ${lang})`), lang),
  ].filter(Boolean).join('\n');

  const html = remplir(gabarit('projet.html'), {
    lang,
    racine,
    source: 'content/accueil.md',
    titre: `${echapper(NOM)}<br>${echapper(metier(lang))}`,
    titre_onglet: echapper(titreOnglet),
    liens_langues: liensLangues(fichier),
    seo: balisesSeo({
      lang,
      fichier,
      titre: titreOnglet,
      description,
      image: urlImage(a.photo_a_propos),
      donnees: {
        '@context': 'https://schema.org',
        '@graph': [SITE_WEB, personne(lang), {
          '@type': 'AboutPage',
          '@id': urlPage(fichier, lang),
          url: urlPage(fichier, lang),
          name: titreOnglet,
          description,
          inLanguage: lang,
          isPartOf: { '@id': `${SITE}#site` },
          mainEntity: { '@id': `${SITE}#jimena` },
        }],
      },
    }),
    fiche: [
      `      <p class="fiche__texte fiche__texte--a-propos">${texteEnHtml(accueil.sections[`a propos ${lang}`], lang)}</p>`,
      `      <dl class="faits">\n${faits}\n      </dl>`,
    ].join('\n'),
    options_diaporama: '',
    diapos: baliseDiapo(a.photo_a_propos, texteBrut(accueil.sections[`photo a propos ${lang}`]) || NOM, racine),
    commandes_diaporama: '',
    libelle_retour: T.retour,
    lien_suivant: '',
    selecteur_langue: selecteurLangue(fichier, lang),
  });
  ecrire(`${lang === 'fr' ? '' : 'en/'}${fichier}`, html);
}
verifierImage(A.photo_a_propos, 'accueil (photo_a_propos)');

/* --- Anciennes adresses ------------------------------------------------------
   « anciennes_pages: a, b » dans une fiche : a.html et b.html (et en/…)
   renvoient vers la page de la fiche, pour ne pas casser les liens existants
   (pages d'agence remplacées par une page par projet). Absentes du sitemap. */
const redirections = [];
function construireRedirection(ancien, p, lang) {
  const cible = `${p.slug}.html`;
  const html = `<!DOCTYPE html>
<!-- Page générée par build.mjs (ancienne adresse de content/projets/${p.slug}.md) : ne pas modifier à la main. -->
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <title>${echapper(`${traduit(p, 'titre', lang)} | ${titreSite(lang)}`)}</title>
  <meta name="robots" content="noindex, follow">
  <link rel="canonical" href="${urlPage(cible, lang)}">
  <meta http-equiv="refresh" content="0; url=${cible}">
  <script>location.replace(${JSON.stringify(cible)} + location.hash);</script>
</head>
<body>
  <a href="${cible}">${echapper(traduit(p, 'titre', lang))}</a>
</body>
</html>
`;
  ecrire(`${lang === 'fr' ? '' : 'en/'}${ancien}.html`, html);
  if (lang === 'fr') redirections.push(`${ancien}.html → ${cible}`);
}

/* --- Génération ---------------------------------------------------------------- */
const RESERVES = ['index', 'projets', 'a-propos'];
for (const p of projets) if (RESERVES.includes(p.slug)) avertir(`${p.slug} : ce nom de fiche est réservé à une page du site`);

for (const lang of LANGUES) {
  construireAccueil(lang);
  construireIndex(lang);
  construireAPropos(lang);
  for (const p of projets) if (p.aUnePage) construireProjet(p, lang);
  for (const p of projets) {
    if (!p.aUnePage || !p.anciennes_pages) continue;
    for (const ancien of p.anciennes_pages.split(',').map((x) => x.trim()).filter(Boolean)) {
      if (parSlug[ancien] || RESERVES.includes(ancien)) avertir(`${p.slug} : ancienne page « ${ancien} » encore utilisée par une page du site`);
      else construireRedirection(ancien, p, lang);
    }
  }
}

/* --- sitemap.xml, robots.txt, llms.txt -------------------------------------- */
const fichiersPages = ['index.html', 'projets.html', 'a-propos.html', ...projets.filter((p) => p.aUnePage).map((p) => `${p.slug}.html`)];
ecrire('sitemap.xml', [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ...fichiersPages.flatMap((f) => LANGUES.map((lang) => [
    '  <url>',
    `    <loc>${urlPage(f, lang)}</loc>`,
    ...LANGUES.map((l) => `    <xhtml:link rel="alternate" hreflang="${l}" href="${urlPage(f, l)}"/>`),
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${urlPage(f, 'fr')}"/>`,
    '  </url>',
  ].join('\n'))),
  '</urlset>',
  '',
].join('\n'));

ecrire('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`);

// llms.txt : résumé en texte simple pour les assistants IA (convention llmstxt.org)
// Texte Markdown sur une ligne (liens conservés, sans ce qui reste à préciser)
const enLigne = (texte = '') => sansTrous(texte).replace(/&nbsp;/g, ' ').replace(/ \/\/ /g, ', ').replace(/\s+/g, ' ').trim();
// Liens internes d'un texte → adresses complètes
const liensComplets = (texte) => texte.replace(/\]\((?!https?:)([^)\s]+)\)/g, (_, url) => `](${SITE}${url})`);
const ligneLlms = (p) => {
  const detail = p.detail ? `, ${p.detail}` : '';
  if (!p.aUnePage) return `- [${p.titre}](${p.lien})${detail}`;
  const faits = p.faits.fr.map((f) => (f.intitule ? `${f.intitule} : ` : '') + enLigne(f.valeur)).filter((l) => !/ : $/.test(l)).join(' ; ');
  const texte = enLigne(p.sections.fr);
  return `- [${p.titre}](${urlPage(`${p.slug}.html`, 'fr')})${detail}${texte ? ` — ${texte}` : ''}${faits ? ` (${faits})` : ''}`;
};
ecrire('llms.txt', [
  `# ${NOM}`,
  '',
  `> ${texteBrut(accueil.sections['description fr'])}`,
  `> ${texteBrut(accueil.sections['description en'])}`,
  '',
  liensComplets(enLigne(accueil.sections['a propos fr'])),
  '',
  ...DOMAINES.flatMap((domaine) => [
    `## ${TEXTES.fr.filtres[domaine].replace(/^./, (c) => c.toUpperCase())}`,
    '',
    ...listes.filter((p) => p.domaine === domaine).map(ligneLlms),
    '',
  ]),
  '## Autres pages',
  '',
  `- [Tous les projets](${urlPage('projets.html', 'fr')})`,
  `- [À propos](${urlPage('a-propos.html', 'fr')})`,
  ...projets.filter((p) => !p.listee && p.aUnePage).map(ligneLlms),
  '',
  '## Contact',
  '',
  `- Adresse : ${lignesAdresse().join(', ')}`,
  `- Téléphone : ${A.telephone}`,
  `- E-mail : ${A.email}`,
  `- Instagram : ${A.instagram}`,
  ...(LINKEDIN ? [`- LinkedIn : ${LINKEDIN}`] : []),
  '',
  '## English',
  '',
  `- [English version of the website](${urlPage('index.html', 'en')})`,
  '',
].join('\n'));

// Supprime les anciennes pages générées dont le .md n'existe plus
for (const dossier of ['', 'en']) {
  const abs = path.join(RACINE, dossier);
  if (!fs.existsSync(abs)) continue;
  for (const f of fs.readdirSync(abs)) {
    const relatif = path.normalize(path.join(dossier, f));
    if (!f.endsWith('.html') || ecrits.has(relatif)) continue;
    if (fs.readFileSync(path.join(abs, f), 'utf8').includes('Page générée par build.mjs')) {
      fs.unlinkSync(path.join(abs, f));
      console.log(`supprimé : ${relatif} (plus de fichier .md)`);
    }
  }
}

/* --- Ce qui reste à préciser (pour Jimena) ---------------------------------- */
const trous = [];
const noterTrous = (ou, quoi, texte) => { if (aDesTrous(texte)) trous.push(`${ou} — ${quoi} : ${[...texte.matchAll(TROU)].map((m) => m[1]).join(' | ')}`); };
for (const cle of ['accroche fr', 'a propos fr', 'en cours fr']) noterTrous('accueil.md', cle, accueil.sections[cle] || '');
for (const p of projets) {
  if (!p.aUnePage) continue;
  noterTrous(`${p.slug}.md`, 'texte', p.sections.fr || '');
  for (const f of p.faits.fr) noterTrous(`${p.slug}.md`, f.intitule, f.valeur);
  for (const lang of LANGUES) {
    const compte = (t) => [...(t || '').matchAll(TROU)].length;
    if (lang !== 'fr' && compte(p.sections[lang]) + p.faits[lang].reduce((n, f) => n + compte(f.valeur), 0) !==
      compte(p.sections.fr) + p.faits.fr.reduce((n, f) => n + compte(f.valeur), 0)) avertir(`${p.slug} : les trous « ??…?? » ne sont pas les mêmes en fr et en ${lang}`);
  }
}
if (trous.length) {
  console.log(`\n✎ ${trous.length} point(s) à préciser${MASQUER_TROUS ? ' (masqués)' : ' (visibles, suivis d\'un astérisque)'} :`);
  for (const t of trous) console.log('  ' + t);
}
if (redirections.length) {
  console.log('\n↪ Redirections (fr et en) :');
  for (const r of redirections) console.log('  ' + r);
}

console.log(`\n${ecrits.size} fichiers générés${avertissements ? `, ${avertissements} avertissement(s)` : ''}.`);

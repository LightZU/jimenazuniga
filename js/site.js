/* ==========================================================================
   Jimena Zúñiga — comportements du site (version B4, décembre 2026)
   --------------------------------------------------------------------------
   1. Accueil : l'interrupteur (halo), les panneaux, les aperçus
   2. Pages projet : photos (défilement auto, clic, clavier, glissé), compteur
   3. Tous les projets : le filtre par domaine, écrit dans l'adresse
   4. Toutes les pages : langue, touche Échap
   Sans script, les pages restent lisibles : les mots de l'accueil sont de vrais
   liens (projets, à propos, contact), les listes et les textes sont dans la page.
   Les classes ajoutées ici sont décrites en tête de css/style.css.
   ========================================================================== */

(function () {
  'use strict';

  var body = document.body;
  var survol = window.matchMedia('(hover: hover)'); // une souris, pas un doigt
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function tous(selecteur, racine) {
    return Array.prototype.slice.call((racine || document).querySelectorAll(selecteur));
  }

  // Au chargement, le navigateur signale un « survol » de l'élément placé sous
  // une souris immobile (ex. sur « contact » après un clic sur « retour »). Comme
  // sur le site d'origine, on ne réagit au survol qu'une fois la souris bougée
  // ou l'écran touché.
  var pointeurActif = false;
  ['mousemove', 'mousedown', 'touchstart'].forEach(function (type) {
    document.addEventListener(type, function () { pointeurActif = true; }, { capture: true, passive: true });
  });

  function auSurvol(el, action) {
    el.addEventListener('mouseenter', function () {
      if (pointeurActif) action();
    });
  }

  /* 1. Accueil --------------------------------------------------------------
     Bleu à l'arrivée. Le premier geste allume l'écran, sans fondu : survol d'un
     mot, ou clic sur le halo. Le halo est l'interrupteur : un nouveau clic éteint
     et rejoue l'arrivée.
     Un panneau ([data-panneau]) contient un libellé et un contenu : le mot laisse
     place à son contenu au survol ; au doigt, un toucher ouvre, un autre referme. */
  var rond = document.querySelector('.rond');
  if (rond) {
    var panneaux = tous('[data-panneau]');
    var points = tous('.panneau, .cote, .langues'); // les huit mots du pourtour
    var apercus = tous('.apercu');
    var allume = false;
    var precharge = false;

    // L'écran allumé est gardé le temps de la visite (sessionStorage) : au retour
    // d'une page ou au changement de langue, l'accueil revient tel qu'on l'a
    // laissé, avec la même taille de halo. Le bleu ne revient qu'à l'arrivée sur
    // le site, au rechargement de la page, ou par le halo.
    var CLE_ETAT = 'jz-accueil-etat';
    var memoire = {
      lire: function () { try { return sessionStorage.getItem(CLE_ETAT); } catch (e) { return null; } },
      ecrire: function (valeur) { try { sessionStorage.setItem(CLE_ETAT, valeur); } catch (e) { /* stockage indisponible */ } },
      effacer: function () { try { sessionStorage.removeItem(CLE_ETAT); } catch (e) { /* idem */ } }
    };

    var echelleCourante = '1';
    function echelle(valeur) {
      if (!valeur) return;
      echelleCourante = valeur;
      rond.style.setProperty('--echelle', valeur);
      if (allume) memoire.ecrire(valeur);
    }

    function sansAnimation(action) {
      rond.style.transition = 'none';
      action();
      void rond.offsetWidth;
      rond.style.transition = '';
    }

    function croise(a, b) {
      return a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2;
    }

    // Aucun mot sous une photo ni sous un texte ouvert : seul le mot recouvert
    // s'efface, les autres restent à leur place.
    function ranger() {
      points.forEach(function (p) { p.style.visibility = ''; });
      var boites = [];
      panneaux.forEach(function (p) {
        if (p.classList.contains('est-ouvert')) boites.push(p.querySelector('.contenu').getBoundingClientRect());
      });
      apercus.forEach(function (image) {
        if (image.classList.contains('est-visible')) boites.push(image.getBoundingClientRect());
      });
      points.forEach(function (p) {
        if (p.classList.contains('est-ouvert')) return;
        var r = p.getBoundingClientRect();
        if (boites.some(function (b) { return croise(b, r); })) p.style.visibility = 'hidden';
      });
    }

    function cacherApercus() {
      apercus.forEach(function (image) { image.classList.remove('est-visible'); });
    }

    function estUneListe(p) {
      return p.classList.contains('panneau--projets') || p.classList.contains('panneau--ateliers');
    }

    function fermer(p) {
      p.classList.remove('est-ouvert');
      if (estUneListe(p)) body.classList.remove('liste-ouverte');
    }

    function fermerTout() {
      panneaux.forEach(fermer);
      cacherApercus();
      ranger();
    }

    function ouvrir(p) {
      panneaux.forEach(function (x) { if (x !== p) fermer(x); });
      p.classList.add('est-ouvert');
      body.classList.toggle('liste-ouverte', estUneListe(p));
      echelle(p.getAttribute('data-echelle'));
      ranger();
    }

    function allumer() {
      if (allume) return;
      allume = true;
      body.classList.add('mode-blanc');
      memoire.ecrire(echelleCourante);
      // les aperçus sont chargés d'avance, une fois l'écran allumé
      if (!precharge) {
        precharge = true;
        setTimeout(function () {
          apercus.forEach(function (image) { new Image().src = image.currentSrc || image.src; });
        }, 600);
      }
    }

    function eteindre() {
      allume = false;
      pointeurActif = false;
      memoire.effacer();
      fermerTout();
      sansAnimation(function () { echelle('1'); }); // le halo blanc rejoue seul son arrivée
      body.classList.remove('mode-blanc');
    }

    // Retour sur l'accueil pendant la visite : écran allumé, sans animation du halo
    var etat = memoire.lire();
    var navigation = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
    if (etat && navigation && navigation.type === 'reload') {
      memoire.effacer();
    } else if (etat) {
      sansAnimation(function () {
        allumer();
        echelle(etat);
      });
    }

    document.addEventListener('click', function (e) {
      if (e.target.closest('.rond')) {
        if (allume) eteindre(); else allumer();
        return;
      }
      allumer();
      if (!e.target.closest('[data-panneau]')) fermerTout(); // un clic dans le vide referme tout
    });

    document.addEventListener('focusin', function (e) {
      if (!e.target.closest('.rond')) allumer();
    });

    // Le halo prend la taille (data-echelle) du mot survolé et la garde ensuite
    tous('[data-echelle]').forEach(function (el) {
      auSurvol(el, function () {
        allumer();
        echelle(el.getAttribute('data-echelle'));
      });
    });

    panneaux.forEach(function (panneau) {
      var libelle = panneau.querySelector('.libelle');
      var contenu = panneau.querySelector('.contenu');

      auSurvol(panneau, function () {
        if (survol.matches) ouvrir(panneau);
      });
      panneau.addEventListener('mouseleave', function () {
        if (!survol.matches) return;
        fermer(panneau);
        cacherApercus();
        ranger();
      });

      libelle.addEventListener('click', function (e) {
        // Au doigt, « projets » mène à la liste complète, avec ses vignettes
        if (panneau.classList.contains('panneau--projets') && !survol.matches) return;
        // Les autres libellés sont des liens de secours (sans script) : on reste sur l'accueil
        e.preventDefault();
        // À la souris, un clic ne referme pas ce que le survol a ouvert
        if (survol.matches || !panneau.classList.contains('est-ouvert')) ouvrir(panneau);
        else { fermer(panneau); ranger(); }
      });

      // Au doigt, toucher le contenu ouvert (hors lien) le referme
      contenu.addEventListener('click', function (e) {
        if (!survol.matches && !e.target.closest('a, button')) { fermer(panneau); ranger(); }
      });
    });

    // Aperçus : un lien [data-apercu="x"] affiche l'image #apercu-x au survol.
    // Une image à la fois, et jamais avant son chargement.
    tous('[data-apercu]').forEach(function (lien) {
      var image = document.getElementById('apercu-' + lien.getAttribute('data-apercu'));
      if (!image) return;
      function montrer() {
        cacherApercus();
        image.classList.add('est-visible');
        if (!image.complete) image.addEventListener('load', ranger, { once: true });
        ranger();
      }
      function cacher() {
        image.classList.remove('est-visible');
        ranger();
      }
      auSurvol(lien, montrer);
      lien.addEventListener('focus', montrer);
      lien.addEventListener('mouseleave', cacher);
      lien.addEventListener('blur', cacher);
    });

    window.addEventListener('resize', ranger);
  }

  /* 2. Photos d'une page projet -----------------------------------------------
     - une photo visible à la fois, remplacée sur place (ni fondu ni glissement) ;
     - défilement toutes les data-delai ms (si data-auto), en pause tant que la
       souris est sur la photo, arrêté définitivement au premier clic ou toucher ;
     - moitié gauche / moitié droite de la photo, compteur, flèches du clavier
       et glissé du doigt. */
  tous('.diaporama').forEach(function (diaporama) {
    var diapos = tous('.diaporama__diapo', diaporama);
    var compteur = diaporama.querySelector('.diaporama__compteur');
    var delai = parseInt(diaporama.getAttribute('data-delai'), 10) || 5000;
    var auto = diaporama.hasAttribute('data-auto') && !reduit;
    var index = 0;
    var minuteur = null;
    var arrete = false;

    if (!diapos.length) return;
    diapos[0].classList.add('est-active');
    if (diapos.length < 2) return;

    function montrer(nouvelIndex) {
      diapos[index].classList.remove('est-active');
      index = (nouvelIndex + diapos.length) % diapos.length;
      diapos[index].classList.add('est-active');
      if (compteur) compteur.textContent = (index + 1) + '/' + diapos.length;
    }

    function suivante() { montrer(index + 1); }
    function precedente() { montrer(index - 1); }

    function lancer() {
      clearTimeout(minuteur);
      if (!auto || arrete) return;
      minuteur = setTimeout(function () {
        suivante();
        lancer();
      }, delai);
    }

    function pause() { clearTimeout(minuteur); }

    function arreter() {
      arrete = true;
      pause();
    }

    var flechePrecedente = diaporama.querySelector('.diaporama__fleche--precedent');
    var flecheSuivante = diaporama.querySelector('.diaporama__fleche--suivant');
    [[flechePrecedente, precedente], [flecheSuivante, suivante], [compteur, suivante]].forEach(function (paire) {
      var commande = paire[0];
      var action = paire[1];
      if (!commande) return;
      commande.addEventListener('click', function () {
        arreter();
        action();
      });
      if (commande.tagName === 'BUTTON') return;
      commande.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          arreter();
          action();
        }
      });
    });

    // Flèches du clavier, où que soit le curseur
    document.addEventListener('keydown', function (e) {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'ArrowRight') { arreter(); suivante(); }
      if (e.key === 'ArrowLeft') { arreter(); precedente(); }
    });

    diaporama.addEventListener('mousedown', arreter);
    diaporama.addEventListener('touchstart', arreter, { passive: true });
    diaporama.addEventListener('mouseenter', pause);
    diaporama.addEventListener('mouseleave', lancer);
    diaporama.addEventListener('focusin', pause);
    diaporama.addEventListener('focusout', lancer);

    // Glissé horizontal du doigt (le clic qui suit le glissé est ignoré)
    var departX = null;
    var departY = null;
    var glisse = false;
    diaporama.addEventListener('touchstart', function (e) {
      departX = e.touches[0].clientX;
      departY = e.touches[0].clientY;
    }, { passive: true });
    diaporama.addEventListener('touchend', function (e) {
      if (departX === null) return;
      var dx = e.changedTouches[0].clientX - departX;
      var dy = e.changedTouches[0].clientY - departY;
      departX = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        glisse = true;
        setTimeout(function () { glisse = false; }, 400);
        if (dx < 0) suivante();
        else precedente();
      }
    });
    diaporama.addEventListener('click', function (e) {
      if (glisse) { e.stopPropagation(); e.preventDefault(); }
    }, true);

    lancer();
  });

  /* 3. Tous les projets ---------------------------------------------------------
     « tous » et cinq domaines, un seul actif à la fois, en bleu. Toute la liste
     reste affichée et cliquable (sur téléphone, le filtre ne garde que son
     domaine). Le filtre est dans l'adresse (projets.html#expositions) : on peut
     l'envoyer. */
  var liste = document.querySelector('.index__liste');
  if (liste) {
    var filtres = tous('.index__filtres a');
    var filtrer = function () {
      var domaine = decodeURIComponent(location.hash.slice(1));
      if (!filtres.some(function (a) { return a.getAttribute('data-filtre') === domaine; })) domaine = '';
      liste.classList.toggle('filtre', !!domaine);
      tous('li', liste).forEach(function (li) {
        li.classList.toggle('dans', !!domaine && li.getAttribute('data-domaine') === domaine);
      });
      filtres.forEach(function (a) {
        if (a.getAttribute('data-filtre') === domaine) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    };
    // (on change de filtre sans allonger l'historique ni faire défiler la page)
    filtres.forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        history.replaceState(null, '', a.getAttribute('data-filtre') ? a.getAttribute('href') : location.pathname + location.search);
        filtrer();
      });
    });
    window.addEventListener('hashchange', filtrer);
    filtrer();
  }

  /* 4. Toutes les pages --------------------------------------------------------- */

  // Changement de langue : on garde l'ancre (le filtre de « tous les projets »)
  tous('.langues a').forEach(function (lien) {
    lien.addEventListener('click', function () {
      if (location.hash) lien.href = lien.href.split('#')[0] + location.hash;
    });
  });

  // Échap : « retour »
  var retour = document.querySelector('.lien-retour');
  if (retour) {
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') location.href = retour.href;
    });
  }
})();

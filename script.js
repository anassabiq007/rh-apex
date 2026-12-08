const form = document.getElementById('form');
const fiche = document.getElementById('fiche');
const statusBox = document.getElementById('status');

let fiches = {};       // toutes les fiches enregistrées
let courante = '';     // fiche affichée
let modifie = false;   // changements non enregistrés ?

// Notes de 1 à 5
document.querySelectorAll('.note').forEach(select => {
  select.add(new Option('—', ''));
  for (let n = 1; n <= 5; n++) select.add(new Option(n, n));
});

function message(texte, erreur = false) {
  statusBox.textContent = texte;
  statusBox.className = erreur ? 'error' : '';
}

// Score pondéré = (note ÷ 5) × poids
function calculer() {
  let total = 0, rempli = false;
  document.querySelectorAll('tr[data-poids]').forEach(ligne => {
    const note = Number(ligne.querySelector('.note').value);
    const score = (note / 5) * Number(ligne.dataset.poids);
    ligne.querySelector('output').textContent = note ? score : '____';
    if (note) { total += score; rempli = true; }
  });
  document.getElementById('total').textContent = rempli ? total : '____';
}

function majListe() {
  fiche.length = 0;
  for (const id of Object.keys(fiches)) {
    const nom = fiches[id].nom;
    fiche.add(new Option('Fiche ' + id + (nom ? ' — ' + nom : ''), id));
  }
  fiche.value = courante;
}

// Bloque la saisie quand il n'y a aucune fiche
function activer(oui) {
  form.querySelectorAll('input, select, textarea').forEach(c => c.disabled = !oui);
  for (const id of ['fiche', 'supprimer', 'enregistrer']) document.getElementById(id).disabled = !oui;
}

// Stockage dans le navigateur (localStorage), sans PHP
const CLE = 'digital-apx-fiches';

function lireStockage() {
  return JSON.parse(localStorage.getItem(CLE) || '{}');
}

async function envoyer(method, { id, data }) {
  const toutes = lireStockage();
  if (id === null) id = Math.max(0, ...Object.keys(toutes).map(Number)) + 1;
  else if (!toutes[id]) throw new Error();
  if (method === 'DELETE') delete toutes[id];
  else toutes[id] = data;
  localStorage.setItem(CLE, JSON.stringify(toutes));
  return { id };
}

function lireFormulaire() {
  const data = {};
  for (const champ of form.elements) {
    if (champ.name) data[champ.name] = champ.type === 'checkbox' ? champ.checked : champ.value;
  }
  return data;
}

function afficher(id) {
  form.reset();
  const data = fiches[id] || {};
  for (const champ of form.elements) {
    if (!champ.name || data[champ.name] === undefined) continue;
    if (champ.type === 'checkbox') champ.checked = data[champ.name];
    else champ.value = data[champ.name];
  }
  courante = id;
  fiche.value = id;
  modifie = false;
  activer(id !== '');
  calculer();
  message('');
}

function charger() {
  try {
    fiches = lireStockage();
    courante = Object.keys(fiches)[0] || '';
    majListe();
    afficher(courante);
  } catch {
    // On bloque la saisie pour ne pas écraser des fiches existantes
    activer(false);
    document.getElementById('ajouter').disabled = true;
    message('Erreur : le stockage du navigateur est inaccessible.', true);
  }
}

form.addEventListener('input', e => {
  // Une seule case possible pour Oui/Non et pour la décision
  const groupe = e.target.dataset.group;
  if (groupe && e.target.checked) {
    form.querySelectorAll(`[data-group="${groupe}"]`).forEach(c => c.checked = c === e.target);
  }
  modifie = true;
  calculer();
  message('Non enregistré');
});

form.addEventListener('submit', async e => {
  e.preventDefault();
  const data = lireFormulaire();
  message('Enregistrement…');
  try {
    const id = courante;
    await envoyer('POST', { id: Number(id), data });
    fiches[id] = data;
    modifie = JSON.stringify(lireFormulaire()) !== JSON.stringify(data);
    majListe();
    message('Enregistré ✔');
  } catch {
    message('Échec de l’enregistrement. Stockage du navigateur indisponible ou plein.', true);
  }
});

// Ajouter une fiche
document.getElementById('ajouter').addEventListener('click', async e => {
  if (modifie && !confirm('Les changements ne sont pas enregistrés. Continuer ?')) return;
  e.target.disabled = true;
  try {
    const { id } = await envoyer('POST', { id: null, data: {} });
    fiches[id] = {};
    courante = String(id);
    majListe();
    afficher(courante);
  } catch {
    message('Échec de l’ajout. Stockage du navigateur indisponible ou plein.', true);
  }
  e.target.disabled = false;
});

// Supprimer la fiche affichée
document.getElementById('supprimer').addEventListener('click', async () => {
  const nom = fiche.options[fiche.selectedIndex].textContent;
  if (!confirm('Supprimer définitivement « ' + nom + ' » ?')) return;
  try {
    await envoyer('DELETE', { id: Number(courante) });
    delete fiches[courante];
    courante = Object.keys(fiches)[0] || '';
    majListe();
    afficher(courante);
  } catch {
    message('Échec de la suppression. Stockage du navigateur indisponible ou plein.', true);
  }
});

// Changer de fiche
fiche.addEventListener('change', () => {
  if (modifie && !confirm('Les changements ne sont pas enregistrés. Continuer ?')) {
    fiche.value = courante;
    return;
  }
  afficher(fiche.value);
});

window.addEventListener('beforeunload', e => { if (modifie) e.preventDefault(); });

charger();

document.getElementById('pdf').addEventListener('click', () => {
  const titre = document.title;
  document.title = fiche.selectedOptions[0]?.textContent || titre;
  window.print();
  document.title = titre;
});

// Agrandit les zones de texte pour ne rien couper dans le PDF
window.addEventListener('beforeprint', () => {
  document.querySelectorAll('textarea').forEach(t => {
    t.style.height = 'auto';
    t.style.height = t.scrollHeight + 2 + 'px';
  });
});
window.addEventListener('afterprint', () => {
  document.querySelectorAll('textarea').forEach(t => t.style.height = '');
});

// Exporter toutes les fiches enregistrées en un seul PDF
document.getElementById('pdfTout').addEventListener('click', () => {
  if (!Object.keys(fiches).length) return alert('Aucune fiche à exporter.');
  if (modifie && !confirm('Les changements non enregistrés ne seront pas exportés. Continuer ?')) return;

  document.getElementById('tout')?.remove();
  const tout = document.createElement('div');
  tout.id = 'tout';

  for (const data of Object.values(fiches)) {
    const page = document.querySelector('main.page').cloneNode(true);
    page.querySelector('.toolbar').remove();
    page.querySelector('#pdfTout').remove();

    page.querySelectorAll('[name]').forEach(champ => {
      const valeur = data[champ.name];
      if (champ.type === 'checkbox') {
        champ.checked = Boolean(valeur);
        champ.toggleAttribute('checked', Boolean(valeur));
      } else if (champ.tagName === 'TEXTAREA') {
        const bloc = document.createElement('div');
        bloc.className = 'texte';
        bloc.textContent = valeur || '';
        champ.replaceWith(bloc);
      } else if (champ.tagName === 'SELECT') {
        champ.value = valeur || '';
      } else {
        champ.value = valeur || '';
        champ.setAttribute('value', valeur || '');
      }
    });

    let total = 0, rempli = false;
    page.querySelectorAll('tr[data-poids]').forEach(ligne => {
      const note = Number(ligne.querySelector('.note').value);
      const score = (note / 5) * Number(ligne.dataset.poids);
      ligne.querySelector('output').textContent = note ? score : '____';
      if (note) { total += score; rempli = true; }
    });
    page.querySelector('#total').textContent = rempli ? total : '____';
    tout.append(page);
  }

  document.body.append(tout);
  document.body.classList.add('impression-tout');
  const titre = document.title;
  document.title = 'Tous les candidats';
  window.addEventListener('afterprint', () => {
    tout.remove();
    document.body.classList.remove('impression-tout');
    document.title = titre;
  }, { once: true });
  window.print();
});

// Exporter toutes les fiches enregistrées vers Excel (CSV)
document.getElementById('excel').addEventListener('click', () => {
  if (!Object.keys(fiches).length) return alert('Aucune fiche à exporter.');
  if (modifie && !confirm('Les changements non enregistrés ne seront pas exportés. Continuer ?')) return;

  const lignes = [['Fiche', 'Nom et prénom', 'Date de l’entretien', 'Recruteur', 'Poste demandé',
    'Disponibilité hebdomadaire', 'Expérience pertinente',
    'Motivation et engagement / 5', 'Compétences liées au poste / 5', 'Communication / 5',
    'Créativité et initiative / 5', 'Organisation et gestion du temps / 5', 'Travail en équipe et responsabilité / 5',
    'TOTAL / 100', 'Question de motivation', 'Question métier',
    'Points forts', 'Points à améliorer', 'Décision finale', 'Commentaire']];
  const poids = [20, 20, 15, 15, 15, 15];

  for (const [id, f] of Object.entries(fiches)) {
    const coches = liste => Object.keys(liste).filter(cle => f[cle]).map(cle => liste[cle]).join(', ');
    const notes = poids.map((p, i) => f['note' + (i + 1)] || '');
    const total = notes.some(Boolean) ? notes.reduce((somme, n, i) => somme + Number(n) / 5 * poids[i], 0) : '';
    const date = [f.jour, f.mois, f.annee].some(Boolean) ? [f.jour, f.mois, f.annee].join('/') : '';

    lignes.push([id, f.nom, date, f.recruteur,
      coches({ poste_media: 'Media', poste_events: 'Responsable des événements' }),
      f.disponibilite, coches({ exp_oui: 'Oui', exp_non: 'Non' }),
      ...notes, total, f.reponse_motivation, f.reponse_metier, f.points_forts, f.points_ameliorer,
      coches({ retenu: 'Retenu(e)', attente: 'En attente', non_retenu: 'Non retenu(e)' }),
      f.commentaire]);
  }

  // Guillemets + protection contre les formules Excel
  const cellule = v => {
    let texte = String(v ?? '');
    if (/^[=+\-@\t\r]/.test(texte)) texte = "'" + texte;
    return '"' + texte.replace(/"/g, '""') + '"';
  };
  const csv = '\uFEFF' + lignes.map(l => l.map(cellule).join(';')).join('\r\n');

  const lien = document.createElement('a');
  lien.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  lien.download = 'candidats.csv';
  lien.click();
  setTimeout(() => URL.revokeObjectURL(lien.href), 1000);
});

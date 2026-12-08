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

// Envoie une demande à PHP
async function envoyer(method, corps) {
  const reponse = await fetch('api.php', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corps)
  });
  if (!reponse.ok) throw new Error();
  return reponse.json();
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
}

async function charger() {
  try {
    const reponse = await fetch('api.php', { cache: 'no-store' });
    if (!reponse.ok) throw new Error();
    fiches = await reponse.json();
    courante = Object.keys(fiches)[0] || '';
    majListe();
    afficher(courante);
  } catch {
    // On bloque la saisie pour ne pas écraser des fiches existantes
    activer(false);
    document.getElementById('ajouter').disabled = true;
    message('Erreur : lancez le projet avec PHP (voir README).', true);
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
    message('Échec de l’enregistrement. Vérifiez que PHP est lancé.', true);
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
    message('Échec de l’ajout. Vérifiez que PHP est lancé.', true);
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
    message('Échec de la suppression. Vérifiez que PHP est lancé.', true);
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

// export pdf 
document.getElementById('pdf').addEventListener('click', () => {
  const titre = document.title;
  document.title = fiche.selectedOptions[0]?.textContent || titre; // nom du PDF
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

window.addEventListener('beforeunload', e => { if (modifie) e.preventDefault(); });

charger();

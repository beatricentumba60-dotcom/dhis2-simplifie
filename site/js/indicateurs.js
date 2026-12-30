// Indicateurs phares. Les formules utilisent la syntaxe DHIS2 : #{element} ou #{element.desagregation}.
// f = facteur, a = 1 si annualisé (x 365 / jours de la période), ref = indicateur officiel équivalent dans DHIS2.
// [J] = jours de la période, [M] = mois de la période. R{nouveau|ancien.X} = canevas 2025 dès 2025, sinon canevas 2019.
const POP = '#{WLSKVyA8LoY}';
const FE = `(${POP} * 0.04)`, SURV = `(${POP} * 0.0349)`, FAP = `(${POP} * 0.21)`;
const plus = (u, c) => c.map(x => `#{${u}.${x}}`).join(' + ');
// Vaccination : le canevas 2025 utilise d'autres codes de désagrégation que l'ancien ; « a|b » lit a dès 2025 et b avant.
const V = u => plus(u, ['dqydGQFHahb|NOHlOxLczjc', 'vbx8t4WAbR8|KPDzIsWq7JK', 'oSYTyzezWif|Dr4rWTqepnP']);   // 0-11 mois
const V2 = u => plus(u, ['g6mIyKoGIh2|QRyK6yxKBU3', 'Rby9Jdri29F|o6NIEn9kH0G', 'FCXzheCQXtr|VrEj0UVVGr4']); // 12-23 mois
const U5 = u => plus(u, ['yI0WfOFcgSc', 'xCV9NGB897u', 'xxMINnPGqUg']);              // moins de 5 ans
const S = (...us) => us.map(u => `#{${u}}`).join(' + ');

export const SOURCES = {
  SNIS: { t: 'RDC, Ministère de la Santé publique, Hygiène et Prévoyance sociale (DSNIS) : définitions des indicateurs nationaux enregistrées dans le DHIS2 (snisrdc.com)' },
  OMS100: { t: 'OMS, Liste mondiale de référence des 100 indicateurs sanitaires de base, 2018' },
  OMSAN: { t: 'OMS, Analyse et utilisation des données des établissements de santé, document de travail, 2019', u: 'https://cdn.who.int/media/docs/default-source/data-quality-pages/facilityanalysisguidance_integratedhealthsservices_fr.pdf?sfvrsn=1ac94c32_3' },
  PALU: { t: 'OMS, Surveillance, suivi et évaluation du paludisme : manuel de référence, 2018' },
  VIH: { t: 'OMS, Lignes directrices consolidées sur l’information stratégique VIH centrée sur la personne, 2022' },
  TB: { t: 'OMS, Définitions et cadre de notification pour la tuberculose' },
  IA2030: { t: 'OMS/UNICEF, Programme pour la vaccination à l’horizon 2030 (IA2030)' },
  SOU: { t: 'OMS/UNFPA/UNICEF, Surveillance des soins obstétricaux d’urgence, 2009' },
  SPHERE: { t: 'Manuel Sphère, 2018 : prise en charge de la malnutrition aiguë sévère' },
  DQR: { t: 'OMS, Data Quality Review (revue de la qualité des données), 2017' }
};
export const DOMAINES = ['Rapportage', 'Consultations et hospitalisation', 'Santé maternelle', 'Santé du nouveau-né', 'Vaccination', 'Planification familiale', 'Paludisme', 'Tuberculose', 'VIH', 'Nutrition', 'Santé de l’enfant', 'Surveillance épidémiologique', 'Violences, sang et gestion'];

let D = '';
const L = [];
// i(id, nom, num, den, description num, description den, sources, options)
const i = (id, nom, num, den, dn, dd, src, o = {}) => L.push({ id, dom: D, nom, num, den, dn, dd, src, f: 100, u: '%', ...o });
const min = v => ({ cible: v, sens: 'min' }), max = v => ({ cible: v, sens: 'max' });

D = DOMAINES[0];
i('completude', 'Complétude des rapports, services de base', 'R{ahT7ysZZ913|pMbC0FJPkcm.ACTUAL_REPORTS}', 'R{ahT7ysZZ913|pMbC0FJPkcm.EXPECTED_REPORTS}', 'Rapports reçus', 'Rapports attendus', ['SNIS', 'DQR'], { zeroVide: 1, ref: 'DfkcOrHAGJP', ...min(90) });
i('promptitude', 'Promptitude des rapports, services de base', 'R{ahT7ysZZ913|pMbC0FJPkcm.ACTUAL_REPORTS_ON_TIME}', 'R{ahT7ysZZ913|pMbC0FJPkcm.EXPECTED_REPORTS}', 'Rapports reçus dans les délais', 'Rapports attendus', ['SNIS', 'DQR'], { zeroVide: 1, ref: 'KlhO7teE8IY', ...min(90) });

D = DOMAINES[1];
i('utilisation', 'Utilisation des services curatifs', '#{DQiMxAlXTOe}', POP, 'Nouveaux cas reçus en consultation', 'Population de l’aire de santé', ['SNIS', 'OMS100'], { a: 1, ref: 'pXcKf305au4' });
i('admission', 'Taux d’hospitalisation', '#{Y7zTdjUfSlz}', POP, 'Malades admis en hospitalisation', 'Population', ['OMS100'], { a: 1, u: 'pour 100 hab./an' });
i('occupation', 'Taux d’occupation des lits', S('NUQPCOifNjK', 'BpZXSoQvbyP'), '#{YBSUx0fI2mv} * [J] / [M]', 'Journées d’hospitalisation (sortants et présents en fin de mois)', 'Lits montés × jours', ['SNIS', 'OMS100'], { ref: 'KFewJ8JEKkg', note: 'DHIS2 compte 30 jours par mois ; ici, le nombre réel de jours est utilisé.' });
i('sejour', 'Durée moyenne de séjour', '#{NUQPCOifNjK}', '#{dalpflTMRMZ}', 'Somme des séjours des malades sortants', 'Malades sortants', ['SNIS', 'OMS100'], { f: 1, u: 'jours', ref: 'nCDQKl6ugg8' });
i('morthosp48', 'Mortalité hospitalière après 48 heures', '#{JfXVBW7VtbC}', '#{Y7zTdjUfSlz}', 'Décès survenus après 48 h', 'Malades admis', ['SNIS'], { ref: 'aooFZXk8UQE', bas: 1 });
i('morthosp', 'Mortalité hospitalière globale', S('JfXVBW7VtbC', 'JLWIeNgoevT'), '#{dalpflTMRMZ}', 'Décès avant et après 48 h', 'Malades sortants', ['OMS100'], { bas: 1 });

D = DOMAINES[2];
i('cpn1', 'Couverture en CPN 1', '#{kGmdIbd3mbn}', FE, 'Femmes reçues en CPN 1', 'Grossesses attendues (4 % de la population)', ['SNIS', 'OMS100'], { a: 1, ref: 'QXAHCS44CjR' });
i('cpn1p', 'CPN 1 avant la 16e semaine', '#{NiNF1GtNTkd}', FE, 'CPN 1 à la 16e semaine', 'Grossesses attendues (4 %)', ['SNIS'], { a: 1, ref: 'BTtKAJPI7AQ' });
i('cpn4', 'Couverture en CPN 4', '#{MuIfWlqJ0Cf}', FE, 'Femmes reçues en CPN 4', 'Grossesses attendues (4 %)', ['SNIS', 'OMS100'], { a: 1, ref: 'z0NQLOcYHjs' });
i('cpnab', 'Abandon entre CPN 1 et CPN 4', '#{kGmdIbd3mbn} - #{MuIfWlqJ0Cf}', '#{kGmdIbd3mbn}', 'CPN 1 moins CPN 4', 'CPN 1', ['OMSAN'], { bas: 1 });
i('accass', 'Accouchements assistés par du personnel qualifié', '#{aoIpDzKttLJ}', FE, 'Accouchements par personnel qualifié', 'Accouchements attendus (4 %)', ['SNIS', 'OMS100'], { a: 1, ref: 'eVbOZqoI7JP' });
i('cesar', 'Césariennes parmi les accouchements en structure', '#{IU7wpHUk8G6}', '#{WgZr7FrDfVn}', 'Césariennes', 'Accouchements en structure', ['SNIS'], { ref: 'WFIp0WtwsRi' });
i('cesarpop', 'Césariennes parmi les naissances attendues', '#{IU7wpHUk8G6}', FE, 'Césariennes', 'Naissances attendues (4 %)', ['SOU', 'OMS100'], { a: 1 });
i('cpon1', 'Consultation postnatale à la 6e heure', '#{n2k6Sbtwtgh}', '#{WgZr7FrDfVn}', 'CPoN 1', 'Accouchements', ['SNIS', 'OMS100'], { ref: 'SOmDIDgWWyS' });
i('cpon2', 'Consultation postnatale au 6e jour', '#{I1x8R4StgSA}', '#{WgZr7FrDfVn}', 'CPoN 2', 'Accouchements', ['SNIS'], { ref: 'GYk67TIDVSI' });
i('cpon3', 'Consultation postnatale au 42e jour', '#{L0GHHIlZDIq}', S('WgZr7FrDfVn', 'YLy9jiGC5ch'), 'CPoN 3', 'Accouchements en structure et dans la communauté', ['SNIS'], { ref: 'xAG9DLU65te' });
i('gatpa', 'Accouchées ayant bénéficié de la GATPA', '#{LzP8VdlRREw}', '#{WgZr7FrDfVn}', 'Accouchées avec GATPA', 'Accouchements', ['SNIS'], { ref: 'RA731xUJnlh' });
i('ferfol', 'Couverture en fer-folate ou MMS', S('eNLOK7WPmy6', 'iVAMagFmtau', 'EvQ5Vcdi6nc'), FE, 'Femmes enceintes supplémentées', 'Grossesses attendues (4 %)', ['SNIS'], { a: 1, ref: 'bALUGZSgtwE', note: 'L’indicateur DHIS2 n’est pas annualisé : il est sous-estimé sur un mois ou un trimestre.' });
i('mmr', 'Mortalité maternelle en structure', '#{j2DKCdQwurw}', '#{gDnbubwzuts}', 'Décès maternels en structure', 'Naissances vivantes en structure', ['SNIS', 'OMS100'], { f: 1e5, u: 'pour 100 000 NV', ref: 'nnHouoQT2Tm', bas: 1, note: 'Mesure les décès notifiés, pas la mortalité maternelle de toute la population. L’indicateur DHIS2 est annualisé, ce qui multiplie par environ 12 un ratio mensuel.' });
i('dmrevus', 'Décès maternels revus', S('QcpvBIDizo9', 'BcCEYja23YE'), S('j2DKCdQwurw', 'TrpiGpPpRl0'), 'Décès maternels revus (structure et communauté)', 'Décès maternels notifiés', ['SNIS'], { ref: 'ug1RV71fjfj' });

D = DOMAINES[3];
i('nmr', 'Mortalité néonatale en structure', '#{Jg1CZ7tCCQV}', '#{gDnbubwzuts}', 'Décès de nouveau-nés, 28 jours ou moins', 'Naissances vivantes', ['SNIS', 'OMS100'], { f: 1000, u: 'pour 1 000 NV', ref: 'G9Lxz6IvkDC', bas: 1, note: 'L’indicateur DHIS2 a un facteur 1 : il affiche une fraction et non un taux pour 1 000.' });
i('mortnat', 'Mortinatalité en structure', S('QRs9kVKS047', 'AJklQZlDGEp'), S('gDnbubwzuts', 'QRs9kVKS047', 'AJklQZlDGEp'), 'Mort-nés frais et macérés', 'Naissances totales', ['OMS100'], { f: 1000, u: 'pour 1 000 naissances', bas: 1 });
i('perinat', 'Mortalité périnatale en structure', S('QRs9kVKS047', 'AJklQZlDGEp', 'i8LtPxBnqnV'), S('gDnbubwzuts', 'QRs9kVKS047', 'AJklQZlDGEp'), 'Mort-nés et décès de 7 jours ou moins', 'Naissances totales', ['OMS100', 'SNIS'], { f: 1000, u: 'pour 1 000 naissances', ref: 'msyclocHF3m', bas: 1, note: 'Le dénominateur OMS est le total des naissances ; DHIS2 utilise les seules naissances vivantes et un facteur 1.' });
i('mnfrais', 'Mort-nés frais parmi les mort-nés', '#{QRs9kVKS047}', S('QRs9kVKS047', 'AJklQZlDGEp'), 'Mort-nés frais', 'Mort-nés', ['SNIS', 'SOU'], { ref: 'lVNE6AcZDzP', bas: 1 });
i('fpn', 'Faible poids de naissance', '#{jDH08sGWeGB}', '#{gDnbubwzuts}', 'Naissances à terme de moins de 2 500 g', 'Naissances vivantes', ['SNIS', 'OMS100'], { ref: 'iRNZj3qV89o', bas: 1 });
i('sein1h', 'Mise au sein dans l’heure', '#{bSINVpDbI6c}', '#{gDnbubwzuts}', 'Nouveau-nés mis au sein dans l’heure', 'Naissances vivantes', ['SNIS', 'OMS100'], { ref: 'JXd5sHBw87Y' });
i('reanim', 'Nouveau-nés réanimés avec succès', '#{IBaNOoWr2X6}', '#{eoIUv4bRBOk}', 'Réanimations réussies', 'Nouveau-nés réanimés', ['SNIS'], { ref: 'R8MpxRq8aTd' });

D = DOMAINES[4];
const vac = (id, nom, u, ref, c = {}, den = SURV, dd = 'Survivants de 0 à 11 mois (3,49 % de la population)') => i(id, nom, V(u), den, 'Enfants de 0 à 11 mois vaccinés', dd, ['SNIS', 'IA2030'], { a: 1, ref, ...c });
vac('bcg', 'Couverture BCG', 'W25tOXS0rxS', 'cWJXYKCXrLx', min(90), FE, 'Naissances vivantes attendues (4 %)');
vac('penta1', 'Couverture Penta 1', 'uNdFg1eymsa', 'k26tJ22Ncpd', min(90));
vac('penta3', 'Couverture Penta 3', 'WWxqaHSeiwd', 'v9b9aYsA5PM', min(90));
vac('vpo3', 'Couverture VPO 3', 'SPGaDDw2JzG', 'PR35pwZEAny', min(90));
vac('pcv3', 'Couverture PCV-13 (3)', 'J8R3WFpMAZI', 'biBItnhkMUe', min(90));
vac('rota3', 'Couverture Rota 3', 'c4VvzI5zTep', 'HX6kfUl1auv', { ...min(90), avant: { an: 2025, num: `${S('Osk6QubPSIY', 'Pl7gozw6dPQ', 'KflWLHJ1y4r')} + ${V('c4VvzI5zTep')}`, den: SURV } });
vac('vpi1', 'Couverture VPI 1', 'I6tLH3nk9tw', 'F35ZsGcz2Lv', min(90));
vac('vpi2', 'Couverture VPI 2', 'wwde2QtlIRN', 'khtnBZ1Ispo', min(90));
const VAR = `${V('pak21wvkWJC')} + ${V('cTLKwfG8pSv')}`; // « VAR » jusqu'en 2023, puis « VAR 1/RR 1 »
vac('var1', 'Couverture VAR 1 / RR 1', 'pak21wvkWJC', 'OKaDG2t6LtN', { ...min(90), avant: { an: 2025, num: VAR, den: SURV } });
i('var2', 'Couverture VAR 2 / RR 2', V2('i5zmivDIHN8'), SURV, 'Enfants de 12 à 23 mois vaccinés', 'Survivants (3,49 %), approximation des 12-23 mois', ['IA2030'], { a: 1, ...min(90) });
vac('vaa', 'Couverture VAA (fièvre jaune)', 'bzD4QxaNkJm', 'j2RPbYTGkAf', min(90));
i('td2', 'Couverture Td 2+ des femmes enceintes', S('RGW6llyyusM', 'hGBtbI7kjvb', 'bZDbSvdUcPC', 'lXstTq1MDSv'), FE, 'Femmes ayant reçu Td 2 à Td 5', 'Grossesses attendues (4 %)', ['SNIS'], { a: 1, ref: 'z4Iqy42FhNf' });
i('abpenta', 'Abandon Penta 1 à Penta 3', `(${V('uNdFg1eymsa')}) - (${V('WWxqaHSeiwd')})`, V('uNdFg1eymsa'), 'Penta 1 moins Penta 3 (0-11 mois)', 'Penta 1 (0-11 mois)', ['SNIS', 'OMSAN'], { ref: 'dIHW8KEuj4d', bas: 1, ...max(10), note: 'Calculé sur les 0-11 mois ; l’indicateur DHIS2 inclut aussi les enfants plus âgés.' });
i('abvar', 'Abandon Penta 1 à VAR 1', `(${V('uNdFg1eymsa')}) - (${V('pak21wvkWJC')})`, V('uNdFg1eymsa'), 'Penta 1 moins VAR 1 (0-11 mois)', 'Penta 1 (0-11 mois)', ['OMSAN'], { bas: 1, ...max(10), avant: { an: 2025, num: `(${V('uNdFg1eymsa')}) - (${VAR})`, den: V('uNdFg1eymsa') } });
i('zerodose', 'Enfants zéro dose estimés', `${SURV} * [J] / 365 - (${V('uNdFg1eymsa')})`, '1', 'Survivants attendus moins enfants ayant reçu Penta 1', '', ['IA2030'], { f: 1, u: 'enfants', bas: 1, note: 'Une valeur négative signale une population cible sous-estimée ou un sur-rapportage.' });
i('ecv', 'Enfants complètement vaccinés', '#{M2JQW0H44dI}', SURV, 'Enfants complètement vaccinés, 0 à 23 mois', 'Survivants (3,49 %)', ['SNIS', 'IA2030'], { a: 1, ref: 'nvPe9ZZiEaH', note: 'L’indicateur DHIS2 lit un élément par sexe, vide au 3e trimestre 2025.' });

D = DOMAINES[5];
const PF = ['PiKQVRCKYSI', 'J4q34CfQRJj', 'xN8g26983mN', 'B2DOsbyPTp2', 'aNfik81BriB', 'LX3fmFaeuDV', 'fExtY1DCfyv', 'YJnWIPvinXu', 'I6AUleHpwPI', 'Ka846zYgMI4', 'dUmGLSIFGFo', 'sUV21npXNSq', 'OcvF6A4mFtJ', 'FNPc5eARs2c', 'VEtcrNLYXLW', 'KRwpXxbjqWd', 'cQSnI1s30s5'];
// Avant le détail par méthode : total des nouvelles acceptantes et des renouvellements
const PFA = S('zcH4sipFcUr', 'qFbtP6YBqkJ');
i('pfacc', 'Acceptantes de méthodes contraceptives', S(...PF), FAP, 'Acceptantes, toutes méthodes suivies par le SNIS', 'Femmes en âge de procréer (21 % de la population)', ['SNIS'], { a: 1, ref: 'paCaOc7ZJFd', note: 'Appelé « taux de prévalence contraceptive » dans DHIS2, mais il compte des acceptantes. La vraie prévalence vient des enquêtes (EDS, MICS). DHIS2 ne l’annualise pas. Avant 2025 : nouvelles acceptantes et renouvellements, série non comparable.', avant: { an: 2025, num: PFA, den: FAP } });
i('pfpp', 'Contraception moderne avant la sortie de maternité', '#{p3haEhkE79m}', '#{WgZr7FrDfVn}', 'Accouchées ayant reçu une méthode moderne', 'Accouchements', ['SNIS'], { ref: 'mXyplXuDVMT' });

D = DOMAINES[6];
const CONF = S('rfeqp2kdOGi', 'AxJhIi7tUam', 'IPnqGkUUN6U'), TEST = S('CIzQAR8IWH1', 'sRbXNrdKvyl', 'uIqmxJcTuub');
i('paluinc', 'Incidence du paludisme confirmé', CONF, POP, 'Cas confirmés simples, graves et communautaires', 'Population', ['PALU', 'SNIS'], { a: 1, f: 1000, u: 'pour 1 000 hab./an', ref: 'Lec4GWffoYT', bas: 1, note: 'La formule DHIS2 multiplie par 1 000 puis encore par 100.' });
i('palutest', 'Cas suspects de paludisme testés', TEST, S('aZwnLALknnj', 'D3h3Qvl0332'), 'TDR et gouttes épaisses réalisés', 'Cas suspects', ['PALU', 'SNIS'], { ref: 'sTTAs6iRDZJ', ...min(95) });
i('palupos', 'Taux de positivité des tests', S('SpmQSLRPMl4', 'e6qMP9fVtG9', 'IPnqGkUUN6U'), TEST, 'Tests positifs', 'Tests réalisés', ['PALU', 'SNIS'], { ref: 'vauJMBDi7tK', bas: 1 });
i('palutrt', 'Cas confirmés traités selon la politique nationale', S('nRm30I4w9En', 'CGZbvJchfjk', 'BCcFZzgTlxQ'), CONF, 'Cas traités selon la politique nationale', 'Cas confirmés', ['SNIS', 'PALU'], { ref: 'clGqEf8CjQu', ...min(95) });
i('palugrave', 'Part du paludisme grave', '#{AxJhIi7tUam}', CONF, 'Cas graves', 'Cas confirmés', ['SNIS'], { ref: 'rdbkbsKYC5b', bas: 1 });
i('palulet', 'Létalité du paludisme grave', '#{wfmDVt6RVm2}', '#{AxJhIi7tUam}', 'Décès dus au paludisme', 'Cas de paludisme grave', ['SNIS'], { ref: 'b8ahXCuEIh3', bas: 1 });
i('palulet5', 'Létalité du paludisme grave, moins de 5 ans', U5('wfmDVt6RVm2'), U5('AxJhIi7tUam'), 'Décès de moins de 5 ans', 'Cas graves de moins de 5 ans', ['SNIS'], { ref: 'PWJNmw5qw8l', bas: 1 });
i('palumort', 'Mortalité due au paludisme', '#{wfmDVt6RVm2}', POP, 'Décès dus au paludisme', 'Population', ['PALU', 'SNIS'], { a: 1, f: 1e5, u: 'pour 100 000 hab./an', ref: 'LuveHJBgNWv', bas: 1, note: 'La formule DHIS2 multiplie par 100 000 puis encore par 100.' });
i('tpi3', 'TPI 3 (SP) parmi les femmes vues en CPN 1', '#{pOZcn5GNnRD}', '#{kGmdIbd3mbn}', 'Femmes ayant reçu la 3e dose de SP', 'CPN 1', ['PALU', 'SNIS'], { ref: 'MqoQlvDcEVB' });
i('miicpn', 'MII distribuées à la CPN 1', '#{uV53nh3MrYl}', '#{kGmdIbd3mbn}', 'MII distribuées à la CPN 1', 'CPN 1', ['SNIS', 'PALU'], { ref: 'iutBeqVM3vb' });

D = DOMAINES[7];
// Canevas PNLT 2024 (mensuel). Avant, les éléments du rapport trimestriel sont utilisés.
const TBN = ['U0h3N36nYP6', 'bdaMQHynRgX', 'nQhErfzfWo2'], NP = ['XkUlBpPEeV5', 'rLky23FfmcI', 'UecU4FxFDHw'];
const NOT = TBN.map(u => plus(u, NP)).join(' + '), NOTA = S('Orjo9ewlU9Z', 'qlkxnlC6dzU', 'ZiF0ngznP1Z', 'l4TyT04yP8f', 'NYxehRdsQx3', 'QNFhsj0fOxK');
const TBR = ['UVikkgoHtsJ', 'gCnzKKpqo0A', 'MVxAAirXkDc'], issue = (...c) => TBR.map(u => plus(u, c)).join(' + ');
const TBE = ['h6x8i3e2wUM', 'x4capnQ8SeS', 'WNGLdWPdBVe'], issueA = (...c) => TBE.map(u => plus(u, c)).join(' + '), TBD = S('Ptstw9MyJGW', 'zkBtvI8tt92', 'FKzUQWzIpN5');
export const TRIMESTRIELS = [...'Orjo9ewlU9Z qlkxnlC6dzU ZiF0ngznP1Z l4TyT04yP8f NYxehRdsQx3 QNFhsj0fOxK DPJMT2rp7Hl FMLmCNm7QTf eO8nthpRoT4 QStu7Ux1Loa JKT1tiuKYNg L06k3eHjzcQ z6JNK69RtLh'.split(' '), ...['Ptstw9MyJGW', 'zkBtvI8tt92', 'FKzUQWzIpN5'], ...TBE.flatMap(u => ['HpNcAMln7et', 'EIWgEW4K3mY', 'R8F4TARR0zk', 'TQFBYE3DgMA'].map(c => `${u}.${c}`))]; // rapports trimestriels avant 2024
const AN = 2024, vieux = 'L’indicateur DHIS2 lit des éléments de l’ancien rapport trimestriel, vides en 2025.';
i('tbnot', 'Notification de la tuberculose', NOT, POP, 'Nouveaux cas et rechutes notifiés, toutes formes', 'Population', ['TB', 'SNIS'], { a: 1, f: 1e5, u: 'pour 100 000 hab./an', ref: 'Gr4YCbAPbL8', note: 'C’est un taux de notification ; DHIS2 l’appelle « incidence ». ' + vieux, avant: { an: AN, num: NOTA, den: POP } });
i('tbsucces', 'Succès thérapeutique de la TB sensible', issue('cuG3cQwRwID', 'KT0hitZNpbz'), issue('wGxeWFDVdmW'), 'Patients guéris ou traitement terminé, nouveaux cas et rechutes', 'Cas enregistrés dans la cohorte', ['TB'], { ref: 'HLgodpFnA5A', ...min(90), note: 'La formule DHIS2 du « taux de succès » additionne les patients décédés. Elle est corrigée ici. ' + vieux, avant: { an: AN, num: issueA('HpNcAMln7et', 'EIWgEW4K3mY'), den: TBD } });
i('tbdeces', 'Décès sous traitement de la TB sensible', issue('tGtE0WWl0fC'), issue('wGxeWFDVdmW'), 'Patients décédés', 'Cas enregistrés dans la cohorte', ['TB', 'SNIS'], { ref: 'UzCgDI9hjxm', bas: 1, note: vieux, avant: { an: AN, num: issueA('R8F4TARR0zk'), den: TBD } });
i('tbpdv', 'Perdus de vue, TB sensible', issue('X5NL6PO2OVi'), issue('wGxeWFDVdmW'), 'Patients perdus de vue', 'Cas enregistrés dans la cohorte', ['TB', 'SNIS'], { ref: 'VzZ9Yz1J2Gx', bas: 1, note: vieux, avant: { an: AN, num: issueA('TQFBYE3DgMA'), den: TBD } });
i('tbenf', 'Part des enfants de 0 à 14 ans parmi les cas de TB', TBN.map(u => `#{${u}.FJ2CeNYsfib}`).join(' + '), NOT, 'Cas de 0 à 14 ans', 'Nouveaux cas et rechutes', ['TB', 'SNIS'], { ref: 'BF7iEkThvdw', note: vieux, avant: { an: AN, num: S('JKT1tiuKYNg', 'L06k3eHjzcQ', 'z6JNK69RtLh'), den: '#{DPJMT2rp7Hl}' } });
i('tbvihtest', 'Patients TB connaissant leur statut VIH', '#{C1gJD3vQdMo}', NOT, 'Patients avec statut VIH connu', 'Nouveaux cas et rechutes', ['TB', 'SNIS'], { ref: 'nK5IMOYNsCp', note: vieux, avant: { an: AN, num: '#{FMLmCNm7QTf}', den: '#{DPJMT2rp7Hl}' } });
i('tbvih', 'Co-infection TB-VIH', '#{dFWleX4Zluq}', '#{C1gJD3vQdMo}', 'Patients TB séropositifs', 'Patients avec statut VIH connu', ['TB', 'SNIS'], { ref: 'VdWlpS68eki', bas: 1, note: vieux, avant: { an: AN, num: '#{eO8nthpRoT4}', den: '#{FMLmCNm7QTf}' } });
i('tbtarv', 'Co-infectés TB-VIH sous TARV', '#{kDZbEfLfe7k}', '#{dFWleX4Zluq}', 'Co-infectés sous TARV', 'Co-infectés', ['TB', 'SNIS'], { ref: 'K0kwyiX0L1V', note: vieux, avant: { an: AN, num: '#{QStu7Ux1Loa}', den: '#{eO8nthpRoT4}' } });

D = DOMAINES[8];
i('tarv', 'Personnes sous TARV', S('uMONAR47oxn', 'lPKezAvALL3'), '[M]', 'Patients sous ARV, anciens et nouveaux cas', 'Nombre de mois de la période', ['SNIS', 'VIH'], { f: 1, u: 'personnes', note: 'File active mensuelle moyenne. Sur une année en cours, la moyenne est sous-estimée car les mois à venir comptent.', avant: { an: 2025, num: S('tsrrDDwbgra', 'J8UWBaRR9d1'), den: '[M]' } });
i('ptmetest', 'Femmes enceintes testées pour le VIH', S('BQZY48zfOg3', 'SKUdTQg7elr'), '#{kGmdIbd3mbn}', 'Testées à la CPN 1 et en salle d’accouchement', 'CPN 1', ['SNIS', 'VIH'], { ref: 'kDMzBwV3sp3', avant: { an: 2025, num: S('u4TptEuJ0ab', 'aEMhUBfFzY8', 'BQZY48zfOg3', 'SKUdTQg7elr'), den: '#{kGmdIbd3mbn}' } });
i('ptmepos', 'Séropositivité à la PTME', S('RiPElfQgxJi', 'JgIwQ6yQ3nB'), S('BQZY48zfOg3', 'SKUdTQg7elr'), 'Femmes diagnostiquées VIH+', 'Femmes testées', ['SNIS'], { ref: 'HUGtttNu4df', bas: 1, avant: { an: 2025, num: S('rEACPJ0KuDv', 'Ed63bQG5e2s', 'RiPElfQgxJi', 'JgIwQ6yQ3nB'), den: S('u4TptEuJ0ab', 'aEMhUBfFzY8', 'BQZY48zfOg3', 'SKUdTQg7elr') } });
i('ptmetarv', 'Femmes enceintes VIH+ mises sous TARV', S('VoPS2bdNj65', 'B5YwlAipGrX'), S('RiPElfQgxJi', 'JgIwQ6yQ3nB'), 'Femmes mises sous TARV', 'Femmes diagnostiquées VIH+', ['SNIS', 'VIH'], { ref: 'vjNRZq7cRei', ...min(95), avant: { an: 2025, num: S('Z86bHthxwVG', 'FFIb4Z6DKXQ', 'VoPS2bdNj65', 'B5YwlAipGrX'), den: S('rEACPJ0KuDv', 'Ed63bQG5e2s', 'RiPElfQgxJi', 'JgIwQ6yQ3nB') } });
i('syph', 'Dépistage de la syphilis en CPN', '#{U9lEhOgse5q}', '#{kGmdIbd3mbn}', 'Femmes dépistées', 'CPN 1', ['SNIS', 'VIH'], { ref: 'Q9xicBx32Vd', avant: { an: 2025, num: S('OfqV5a6jIKv', 'U9lEhOgse5q'), den: '#{kGmdIbd3mbn}' } });
i('cvsup', 'Suppression virale (charge virale de routine)', S('cOVTY4rfPSO', 'TMHscRh4sno'), S('cOVTY4rfPSO', 'TMHscRh4sno', 'UyuIevFD5TP'), 'Résultats de 1 000 copies/ml ou moins', 'Résultats rendus', ['VIH'], { ...min(95), avant: { an: 2025, num: '#{ThZQyrq8ihW}', den: '#{RlJSLqjgqco}' } });

D = DOMAINES[9];
i('pb125', 'Enfants de 6 à 59 mois avec PB < 125 mm', '#{yisZ5RJ7ilN}', plus('zrsma7SQkbW', ['Dl5DTT7zYLV', 'QCLtpvGarcp', 'sv1SxqCgbv1']), 'Enfants avec PB < 125 mm', 'Enfants de 6 à 59 mois vus à la CPS', ['SNIS'], { ref: 'bu2K1Vem1hp', bas: 1 });
i('vita', 'Supplémentation en vitamine A, 6 à 59 mois', '#{SKDIcrpDbwz}', `(${POP} * 0.169)`, 'Enfants supplémentés', 'Enfants de 6 à 59 mois (16,9 %)', ['SNIS', 'OMS100'], { ref: 'MSqB81B8J7e', note: 'À lire de préférence par semestre.' });
i('untag', 'Guérison à l’UNTA, tous âges', '#{EFZmTN1hyHV}', S('EHEOaBi14NG', 'kfyEce7bzWh', 'EFZmTN1hyHV', 'mjJdQHIRTz0'), 'Enfants guéris', 'Guéris, décès, abandons et non-répondants', ['SNIS', 'SPHERE'], { ref: 'JIBTkrkjMHb', ...min(75), note: 'DHIS2 annualise cette proportion, ce qui la gonfle sur un mois ou un trimestre.' });
i('untig', 'Guérison à l’UNTI, tous âges', '#{eJnFOL1LPrJ}', S('eJnFOL1LPrJ', 'edc5Wl0thpm', 'ulxNCNdqRRK', 'ULWYMxMCDpj'), 'Enfants guéris', 'Guéris, décès, abandons et non-répondants, hors transferts', ['SNIS', 'SPHERE'], { ref: 'B9oTnCg7zQs', ...min(75), note: 'DHIS2 annualise cette proportion, ce qui la gonfle sur un mois ou un trimestre.' });
const UNTI = S('ulxNCNdqRRK', 'Q0z1uQynmgv', 'edc5Wl0thpm', 'eJnFOL1LPrJ', 'ULWYMxMCDpj', 'fVUZiwE7bS4');
i('untid', 'Décès à l’UNTI', '#{edc5Wl0thpm}', UNTI, 'Décès', 'Total des sorties', ['SNIS', 'SPHERE'], { ref: 'j4KEEC4bBp0', bas: 1, ...max(10) });
i('untia', 'Abandons à l’UNTI', '#{ulxNCNdqRRK}', UNTI, 'Abandons', 'Total des sorties', ['SNIS', 'SPHERE'], { ref: 'rCT3xuZEXe5', bas: 1, ...max(15) });

D = DOMAINES[10];
const y = u => `#{${u}.yI0WfOFcgSc}`;
i('pneutrt', 'Pneumonies simples traitées, moins de 5 ans', y('sUVL3kym5uR'), y('BjzoMcHdu1k'), 'Cas traités correctement', 'Cas de pneumonie simple', ['SNIS', 'OMS100'], { ref: 'JrKv8XtlWKx' });
i('pneulet', 'Létalité de la pneumonie grave, moins de 5 ans', y('UgI0jQybW1l'), y('hoPZUCWGbvD'), 'Décès', 'Cas de pneumonie grave', ['SNIS'], { ref: 'ReY9MToGmID', bas: 1 });
i('diartrt', 'Diarrhées traitées, moins de 5 ans', ['zLf8C0p2Zgd', 'E3z8pyIyO6C', 'uiRxrOsuuCr'].map(y).join(' + '), ['e8kkhUinpNJ', 'kEUOeuRvDWk', 'zLeY0EViRHg'].map(y).join(' + '), 'Cas traités', 'Cas de diarrhée', ['SNIS', 'OMS100'], { ref: 'dKlZWO74pXG' });

D = DOMAINES[11];
const surv = (id, n, cas, dec, ref) => {
  i(id + 'cas', `${n} : cas notifiés`, `#{${cas}}`, '1', 'Cas suspects notifiés', '', ['SNIS'], { f: 1, u: 'cas', bas: 1 });
  i(id + 'let', `${n} : létalité`, `#{${dec}}`, `#{${cas}}`, 'Décès notifiés', 'Cas notifiés', ['OMSAN'], { bas: 1, ref, ...(id === 'chol' ? max(1) : {}) });
};
surv('rou', 'Rougeole', 'qefGtS4yIRf', 'I9b3EuPa3vy'); surv('chol', 'Choléra', 'ssoXnuwTM8I', 'eaQ2DN4V4Cz'); surv('mpox', 'Mpox', 'rBsPKEz7QG6', 'YaO5n8V4Y43');

D = DOMAINES[12];
i('svs72', 'Violences sexuelles vues avant 72 heures', '#{jggGqzimPi0}', '#{AzbPgAky5SS}', 'Nouveaux cas vus avant 72 h', 'Nouveaux cas de violences sexuelles', ['SNIS'], { ref: 'xnDKVcLKA19' });
i('sang', 'Transfusions avec sang testé aux 4 marqueurs', '#{LFc3X17Jpsl}', S('KAu3xqUsdfD', 'DKKFR9zMjuB', 'nmIQ3O8NnMs', 'jeyjqbpxNUe'), 'Transfusions avec poches testées', 'Transfusions réalisées : sang total, concentrés, plaquettes, plasma', ['SNIS'], { ref: 'GBqrLH8fY8A', ...min(95), note: 'L’indicateur DHIS2 ne divise que par les transfusions de sang total et dépasse donc 100 %.' });
i('superv', 'Supervisions réalisées par l’équipe cadre de zone', '#{wPhEOPs1VSw}', '#{BqD7WfEaOGL}', 'Supervisions réalisées', 'Supervisions programmées', ['SNIS'], { ref: 'P7YP5utRNC7', avant: { an: 2025, num: S('CGpWalpOfXl', 'HICNtZBQViG'), den: S('sUvzsalC7NN', 'lQt1lkht038') } });

export const PHARES = L;
// Version de la formule valable pour la période (changement de canevas).
export const version = (ind, pe) => ind.avant && +pe.slice(0, 4) < ind.avant.an ? { ...ind, ...ind.avant } : ind;

// Contrôles de cohérence : a doit être inférieur ou égal à b.
export const COHERENCES = [
  ['Penta 3 ≤ Penta 1', '#{WWxqaHSeiwd}', '#{uNdFg1eymsa}'],
  ['CPN 4 ≤ CPN 1', '#{MuIfWlqJ0Cf}', '#{kGmdIbd3mbn}'],
  ['TPI 3 ≤ CPN 1', '#{pOZcn5GNnRD}', '#{kGmdIbd3mbn}'],
  ['Accouchements par personnel qualifié ≤ accouchements', '#{aoIpDzKttLJ}', '#{WgZr7FrDfVn}'],
  ['TDR positifs ≤ TDR réalisés', '#{SpmQSLRPMl4}', '#{CIzQAR8IWH1}'],
  ['Tests du paludisme ≤ cas suspects', S('CIzQAR8IWH1', 'sRbXNrdKvyl'), '#{aZwnLALknnj}'],
  ['Paludisme simple traité ≤ paludisme simple confirmé', '#{nRm30I4w9En}', '#{rfeqp2kdOGi}'],
  ['Décès du paludisme ≤ paludisme grave', '#{wfmDVt6RVm2}', '#{AxJhIi7tUam}']
];
// Données traceuses pour les valeurs aberrantes, les données manquantes et la tendance.
export const TRACEURS = [
  ['DQiMxAlXTOe', 'Nouveaux cas en consultation'], ['kGmdIbd3mbn', 'CPN 1'], ['WgZr7FrDfVn', 'Accouchements'], ['uNdFg1eymsa', 'Penta 1'],
  ['WWxqaHSeiwd', 'Penta 3'], ['pak21wvkWJC', 'VAR 1 / RR 1'], ['rfeqp2kdOGi', 'Paludisme simple confirmé'], ['CIzQAR8IWH1', 'TDR réalisés']
];

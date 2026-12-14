-- Tableau de saisie : une croix dans la case d'un mois = versement noté sans montant relevé (espèces par défaut).
-- Le montant devient facultatif : vide = « versé, montant non noté ». Les totaux l'ignorent (compté 0).
alter table cotisations alter column montant drop not null;
alter table cotisations drop constraint if exists cotisations_montant_check;
alter table cotisations add constraint cotisations_montant_check check (montant is null or (montant > 0 and montant < 100000));
comment on column cotisations.montant is 'Montant versé ; vide = versement noté d''une croix dans le tableau (montant non relevé)';

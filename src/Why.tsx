import type { ReactNode } from 'react';

type Source = [text: string, name: string, url: string];
/** What the rating of a plan rests on, see effect.ts. */
export const PLAN: Source[] = [
  ['Seria, w której mięsień tylko pomaga, liczy się za pół. Masa rośnie z liczbą serii, siła szybciej przestaje od nich rosnąć, za to zyskuje na częstszym treningu.', 'Pelland i in., Sports Medicine 2026', 'https://link.springer.com/10.1007/s40279-025-02344-w'],
  ['Na siłę najlepiej działa ciężar powyżej 80% maksa, na masę różne ciężary działają podobnie.', 'Currier i in., BJSM 2023', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10579494/'],
  ['Masa rośnie lepiej, gdy kończysz serię blisko upadku. Dla siły nie ma to dużego znaczenia, możesz zostawić zapas.', 'Robinson i in., Sports Medicine 2024', 'https://link.springer.com/article/10.1007/s40279-024-02069-2'],
  ['Siła rośnie najbardziej w ćwiczeniach z początku sesji. Dla masy kolejność nie ma znaczenia.', 'Nunes i in., 2021', 'https://pubmed.ncbi.nlm.nih.gov/32077380/'],
  ['Praca statyczna wzmacnia głównie w kącie, w którym trzymasz.', 'Lanza i in., 2019', 'https://link.springer.com/article/10.1007/s00421-019-04229-z'],
];
/** What the map of muscles and days rests on. */
export const OVERLAP: Source[] = [
  ['Mięsień rośnie podobnie przy ciężkich i lżejszych seriach blisko upadku, siła lepiej przy ciężkich. Dlatego 3×5 liczy się po obu stronach.', 'Lopez i in., 2021', 'https://pubmed.ncbi.nlm.nih.gov/33433148/'],
  ['Bardzo krótkie serie dają mięśniom mniej: przy tej samej liczbie serii 8–12 powtórzeń powiększyło udo bardziej niż 2–4.', 'Schoenfeld i in., 2016', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5131226'],
  ['7 serii po 4 powtórzenia, 4 po 8 i 3 po 12 dało podobny przyrost mięśnia. Siła rosła najsłabiej przy 12.', 'Kubo i in., 2020', 'https://pubmed.ncbi.nlm.nih.gov/32304514/'],
  ['Trzymania budują mało mięśnia, zwłaszcza w pozycji skróconej: 0,1–0,8% tygodniowo wobec 0,9–1,7% w rozciągniętej. Dlatego Iso10 i Ch10 to dla masy ok. 1/3 serii (nasz szacunek).', 'Oranchuk i in., 2019', 'https://pubmed.ncbi.nlm.nih.gov/30580468/'],
  ['Trening dzień po dniu dał w badaniu taką samą siłę jak z przerwami. Oznaczenie „ciężko dzień po dniu” to więc ostrożność, a nie dowód, że plan nie zadziała.', 'Yang i in., 2018', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6015912'],
  ['Powód ostrożności to ścięgna: ich przebudowa po wysiłku trwa do ok. 3 dni.', 'Miller i in., 2005', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC1474228'],
];
/** What forecasts and verdicts on progress rest on, see forecast.ts and status.ts. */
export const PROGRESS: Source[] = [
  ['Siła rośnie po krzywej logarytmicznej: najwięcej na początku, potem coraz wolniej. Tak wyszło u 14 690 osób śledzonych do prawie 7 lat.', 'Steele i in., 2022', 'https://pure.solent.ac.uk/en/publications/long-term-time-course-of-strength-adaptation-to-minimal-dose-resi/'],
  ['Trójboiści zyskują ok. 7,5–12,5% w pierwszym roku startów i ok. 12,5–20% po 10 latach. Stąd typowe tempo, zanim poznam Twoje.', 'Latella, Steele i in., 2023', 'https://pure.solent.ac.uk/en/publications/using-powerlifting-athletes-to-determine-strength-adaptations-acr/'],
  ['Dwa testy maksa tej samej siły różnią się zwykle o ok. 4%. Stąd zakres prognozy i ostrożność przy małych zmianach.', 'Grgic i in., 2020', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7367986/'],
  ['Dokładanie powtórzeń działa podobnie jak dokładanie ciężaru, dlatego jedno i drugie liczy się jako progres.', 'Plotkin i in., PeerJ 2022', 'https://peerj.com/articles/14142'],
  ['Siłę utrzymuje nawet jedna sesja w tygodniu, jeśli ciężar zostaje ten sam.', 'Spiering i in., 2021', 'https://pubmed.ncbi.nlm.nih.gov/33629972/'],
  ['Po 10 tygodniach przerwy dawny poziom wracał w ok. 5 tygodni.', 'Halonen i in., 2024', 'https://pubmed.ncbi.nlm.nih.gov/39364857/'],
];
export function Why({ list, children }: { list: Source[]; children?: ReactNode }) {
  return <details className="why"><summary>Skąd te zasady</summary><ul>
    {list.map(([text, name, url]) => <li key={url}>{text} <a href={url} target="_blank" rel="noreferrer">{name}</a></li>)}
    <li>{children ?? 'To badania na dużych, ogólnych grupach, nie na armwrestlerach. Gdy masz dość własnych wyników, liczą się przede wszystkim one.'}</li>
  </ul></details>;
}

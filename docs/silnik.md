# Silnik progresji

Silnik odpowiada na jedno pytanie: **co zrobić z tym ćwiczeniem na następnym treningu?**
Siedzi w `src/engine/`. Ekrany tylko pokazują jego odpowiedź, same nic nie liczą.

```mermaid
flowchart LR
  A[Wejście<br/>ćwiczenie + poprzednie treningi + dzień] --> B[1. Ścieżka<br/>na którym jest etapie]
  B --> C[2. Zasada<br/>jak rośnie na tym etapie]
  C --> D[3. Stan<br/>co znaczy ostatni trening]
  D --> E[4. Przerwa<br/>ile dni minęło]
  E --> F[Wyjście<br/>ciężar, powtórzenia, serie i powód]
```

Zawsze to samo wejście daje tę samą odpowiedź. Silnik nie czyta bazy, zegara ani innych ćwiczeń i niczego nie zapisuje: wszystko wylicza od nowa z treningów. Dlatego poprawienie starego treningu od razu poprawia podpowiedź.

## Wejście (`Input`)

| Pole | Co to |
|---|---|
| `today` | dzień treningu, dla którego pytamy |
| `item` | ćwiczenie w planie: serie, powtórzenia, rola, własna zasada |
| `ex` | ćwiczenie z bazy: najmniejszy skok ciężaru, wybrana ścieżka |
| `past` | poprzednie treningi tego ćwiczenia z tymi samymi seriami, od najnowszego. Gdy przy ćwiczeniu liczy się miejsce, tylko z tego miejsca |

## Wyjście (`Decision`)

| Pole | Co to |
|---|---|
| `path` | na którym etapie ścieżki jest i od ilu treningów stoi |
| `rule` | zasada, która teraz prowadzi |
| `weights` | ciężar każdej ręki, od którego silnik liczył |
| `hands` | dla każdej ręki: stan, z ilu na ile, powód słowami |

## 1. Ścieżka: na którym jest etapie

Domyślne ścieżki (można je zmienić w Plan → Metody treningowe → Progresja):

| Ścieżka | Etap 1 | Etap 2 |
|---|---|---|
| Siła | klasycznie: komplet = więcej kg | ciężej od 3 powtórzeń, wracasz do 5, znowu ciężej |
| Hipertrofia | więcej powtórzeń, potem kg | więcej serii, potem kg |
| Iso | dłużej, potem kg | więcej serii, potem kg |

```mermaid
stateDiagram-v2
  [*] --> Etap1
  Etap1 --> Etap2: 2 treningi bez poprawy
  Etap2 --> Etap1: ciężar wzrósł (gdy etap ma powrót)
  Etap2 --> Etap2: ostatni etap zostaje
  Etap1 --> [*]: nowy plan albo przerwa od 21 dni
  Etap2 --> [*]: nowy plan albo przerwa od 21 dni
```

- **Poprawa** to więcej kg albo, przy tym samym ciężarze, więcej powtórzeń, choćby jednej ręki.
- Pierwsze zdjęcie ciężaru na danym etapie to nowy start, a nie brak poprawy.
- Nie liczą się treningi z bólem, lżejsze dni ani zrobione najwyżej w połowie.
- Gdy najmniejszy skok to ponad 4,5% ciężaru, siła zaczyna od razu od etapu „ciężej od 3 powtórzeń”, bo na zwykłe 3×5 taki skok jest za duży.
- „Więcej serii” wraca do powtórzeń albo sekund, gdy ciężar wzrośnie. „Ciężej od 3 powtórzeń” nie wraca.

## 2. Zasada: jak rośnie

| Zasada | Co rośnie | Kiedy rośnie ciężar |
|---|---|---|
| `weight` klasyczna | kg | komplet serii |
| `double` | powtórzenia | góra zakresu w każdej serii |
| `heavy` | powtórzenia od mniejszej liczby | góra zakresu w każdej serii |
| `sets` | serie | komplet przy największej liczbie serii |
| `hold` | sekundy, przy Iso8 i Iso10 od 8 do 12 | 12 s w każdej serii, potem znowu od 8, a gdy skok to ponad ok. 6% ciężaru, od 6. „Zapas 3+” przeskakuje o 4 s |
| `feel` | kg według oceny | zapas 1–2: jeden skok, 3+: dwa |
| `reps`, `time` | same powtórzenia albo sekundy | nigdy |

Skok to 2,5% ciężaru, zaokrąglone do najmniejszego skoku ćwiczenia, ale co najmniej jeden skok.
Zasada ustawiona ręcznie w planie wyłącza ścieżkę. Rehab nie ma progresji.

## 3. Stan: co znaczy ostatni trening

Ręka jest zawsze w dokładnie jednym stanie. Wygrywa pierwszy pasujący:

| Stan | Kiedy | Co dalej |
|---|---|---|
| `pain` | ocena „ból” | ten sam ciężar |
| `pause` | 14–20 dni przerwy | to samo jeszcze raz |
| `back` | od 21 dni przerwy | ok. 5% mniej, od 42 dni ok. 10% mniej |
| `switch` | etap zmienia liczbę powtórzeń | ciężar przeliczony na nową liczbę |
| `step` | etap właśnie się skończył i brakło powtórzeń | ok. 5% mniej i nowa zasada |
| `light` | „zapas 3+” albo co najmniej 3 powtórzenia ponad cel | od razu większy skok, najwyżej ok. 15% |
| `heavy` | brakło 1/3 powtórzeń, albo 1/5 dwa razy z rzędu | mniej, tyle żeby cel był do zrobienia |
| `up` | cel zrobiony | więcej kg |
| `climb` | w drodze do celu | powtórzenie, 2 sekundy albo seria więcej |
| `repeat` | celu brakło, albo był „ledwo” | to samo jeszcze raz |

Uwagi:

- Każda ręka idzie po swojemu. Wspólna jest tylko liczba serii.
- „Ledwo” zatrzymuje ciężar na sile. Przy hipertrofii i na etapie „ciężej od 3 powtórzeń” nie, bo tam serie mają być blisko granicy.
- Ból liczy się po ocenie danej ręki, a przy zasadzie „serie” po gorszej z rąk.
- Gdy ćwiczenie i tak wypada co 2 tygodnie, 14–20 dni to nie przerwa.
- Po bólu ciężar nie spada sam. Dopiero od 21 dni przerwy jest lżej, tak jak bez bólu.
- **Lżejszy dzień** (mniej serii niż w planie, ale w żadnej nie brakło powtórzeń) to odpoczynek, a nie wynik: silnik go pomija i idzie dalej od ostatniego pełnego treningu. Tak samo z treningiem przerwanym z braku czasu. Liczy się tylko, gdy był pierwszym po bólu, i gdy takich treningów jest więcej niż 2 z rzędu, bo to już zwykły sposób trenowania.
- Seria pominięta dlatego, że w poprzedniej brakło powtórzeń, to nie lżejszy dzień i liczy się normalnie.
- Ręka pominięta na ostatnim treningu idzie od swojego ostatniego.

## Czego silnik nie robi

| Co | Gdzie |
|---|---|
| ciężar na pierwszy raz (z maksa albo z innych serii) | `firstWeight` w `logic.ts` |
| „stoi”, zmęczenie, lżejszy tydzień: patrzą na cały plan i tylko podpowiadają | `plateau.ts`, `hints.ts` |
| prognozy maksa i ciężaru | `forecast.ts`, `outlook.ts` |

## Pliki i testy

| Plik | Co w nim jest |
|---|---|
| `engine/index.ts` | `decide(wejście)`: cztery kroki po kolei i przerwa |
| `engine/types.ts` | wejście, wyjście i lista stanów |
| `engine/path.ts` | maszyna stanów ścieżki: `START`, `advance(stan, trening)` |
| `engine/rule.ts` | zasady i skoki ciężaru |
| `engine/answers.ts` | stany: lista funkcji pytanych po kolei, wygrywa pierwsza, która ma odpowiedź |

Testy są w `test/engine.test.ts`: tabela „treningi → odpowiedź” z każdym stanem, wszystkie przejścia ścieżki i 4000 losowych historii, na których sprawdzane są obietnice z tabeli stanów. Test pilnuje też, żeby lista stanów tutaj i w kodzie była ta sama.

**Zmiana zachowania** = wiersz w tabeli testów, funkcja w `answers.ts`, wiersz w tym pliku.

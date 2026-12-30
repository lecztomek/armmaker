# Specyfikacja – Armwrestling Training Tracker

> Repo jest publiczne: wymiary ciała, rekordy, cele i ciężary startowe celowo pominięto. Trafią do bazy danych użytkownika.

## 1. Cel

Prywatna aplikacja webowa do planowania, rejestrowania i optymalizacji treningu armwrestlingowego. Zastępuje arkusze Excel, upraszcza wpisywanie wyników na telefonie, automatycznie analizuje progres, stagnację i skuteczność bloków. Polski interfejs, kilogramy, komputer i telefon (**telefon jest kluczowy**).

**Najważniejsze założenie:** aplikacja nie tylko rejestruje treningi, ale pomaga podejmować decyzje na podstawie rzeczywistego progresu.

## 2. Koncepcja treningowa

- Trening blokowy, każdy blok ma określone priorytety; blok siłowy trwa około 8 tygodni.
- Obecny blok: pronacja, backpressure i cup. Kolejny: side pressure. Pozostałe kierunki są podtrzymywane.
- Pomiędzy blokami opcjonalnie 3 tygodnie sparingowe.
- Trening według numerów sesji, nie dni tygodnia. Dodatkowy dzień wolny nie resetuje cyklu.
- Osobna progresja lewej i prawej ręki.
- Testy maksymalne na początku i końcu bloków.
- Minimalizacja zmian ćwiczeń, zachowanie porównywalności wyników.

## 3. Aktualny plan – cykl 6-dniowy

Start bloku: 24.12.2026.

| Dzień | Ćwiczenie | Serie robocze |
|---|---|---|
| 1 | Pronacja – rączka wspinacza, temblak | 4×10 s |
| 1 | Engin pronacja | 3×MAX powt. |
| 1 | Hammer na kracie siedząc, lekka supinacja (oburącz) | 3×5 |
| 1 | Facepull band | 4 serie |
| 2 | Wrist curl HARD | 3×5 |
| 2 | Todd side pressure | 3×5 |
| 2 | Wojnar fingers | Ch10 |
| 3 | Wolne | — |
| 4 | Devon backpressure siedząc HARD | 3×5 |
| 4 | Pronacja – rączka wspinacza, temblak | 4×10 s |
| 4 | Engin pronacja MEDIUM | 3×MAX powt. |
| 4 | Horizontal drag Rino | 2×Ch10 |
| 5 | Wrist curl MEDIUM | 2×8 |
| 5 | Internal rotation | 3×10–13 |
| 5 | Wojnar fingers | Ch10 |
| 6 | Wolne | — |

Plan w pełni edytowalny. Ch10 to własny protokół treningowy z konfigurowalnymi parametrami.

## 4. Rekordy i cele

Ruchy: pronacja Devon, backpressure, side pressure, cup (wrist curl), riser, ścisk (dynamometr). Wartość dla prawej i lewej ręki oraz opcjonalny cel długoterminowy. Rekord ma datę, metodę pomiaru i informację: rzeczywisty maks czy szacunek. Profil: wzrost, waga, kategoria startowa, obwody ramienia, przedramienia i nadgarstka.

## 5. Główne ekrany

| Ekran | Funkcjonalność |
|---|---|
| Dashboard | Następna sesja, ostatnie rekordy, progres bloku, cele |
| Trening | Szybkie wpisywanie serii, podgląd poprzedniej sesji, timer |
| Plan | Edytor ćwiczeń, cykli, bloków i priorytetów |
| Progres | Wykresy, trendy, objętość, stagnacje, asymetria |
| Rekordy | Maksima, historia testów, cele, porównania |
| Regeneracja | Ścisk, ból, sen, samopoczucie, sparingi |
| Dane | Import, eksport, kopie zapasowe |

## 6. Rejestrowanie treningu

Każda seria: ciężar; powtórzenia lub czas izometrii; ręka (lewa, prawa, oburącz); typ (rozgrzewkowa, robocza, testowa); opcjonalnie RIR/RPE; notatka; poprawność techniczna.

Rozgrzewka automatycznie proponowana na podstawie ciężaru roboczego. Wbudowany timer izometrii i przerw, bez dźwięku.

## 7. Biblioteka ćwiczeń

Każde ćwiczenie: nazwa i kierunek siły; wariant wykonania; rączka, rodzaj i wysokość wyciągu; opis pozycji, kąta i zakresu ruchu; opcjonalne zdjęcie lub film; protokół progresji; minimalny skok ciężaru.

Warianty tego samego ruchu mają osobne historie. Np. Devon pronation lift i izolowana pronacja należą do jednej kategorii, ale ich kilogramy nie są bezpośrednio porównywalne.

## 8. Automatyczna analiza

- Progres w kg i procentach, rekordy osobiste.
- Szacowany 1RM dla ćwiczeń dynamicznych.
- Progres ciężaru przy identycznym czasie izometrii.
- Objętość na cykl i średnia tygodniowa.
- Liczba dni i sesji bez progresu; potencjalna stagnacja po 4–6 porównywalnych sesjach.
- Skuteczność poszczególnych bloków.
- Porównanie lewej i prawej ręki, proporcje głównych kierunków siły.
- Zależność wyników od odpoczynku i sparingów.
- Prognoza logarytmiczna aktualizowana na podstawie faktycznych wyników.

**Sugestie progresji:** po wykonaniu wszystkich zaplanowanych serii poprawną techniką aplikacja proponuje zwiększenie obciążenia o zdefiniowany skok (np. 0,5 lub 1 kg). Użytkownik zatwierdza zmianę.

## 9. Przechowywanie danych

- Trwała baza danych, niezależna od pamięci przeglądarki.
- Konta użytkowników i synchronizacja między urządzeniami.
- Import historycznych arkuszy Excel; eksport do XLSX i CSV.
- Pełny backup i odtworzenie z JSON; automatyczne kopie zapasowe.
- Historia wersji planów – edycja planu nie zmienia historycznych treningów.
- Możliwość przeniesienia wszystkich danych poza aplikację.

## 10. Wygląd i UX

Prosty, szybki, mobilny interfejs sportowo-analityczny. Duże pola do wpisywania ciężarów, minimum kliknięć, czytelne wykresy, jasny i ciemny motyw.

## 11. Ustalenia (uzupełnienie specyfikacji)

- **Miejsce treningu** (Dom / Krk / Factory, edytowalne) wybierane przed startem. Ćwiczenia zależne od wyciągu mają osobną historię ciężarów w każdym miejscu.
- **Lewa i prawa** ręka ćwiczone razem: jedna seria = wynik P i L.
- **Protokoły:** 3×5 = 3 serie robocze po 5 powtórzeń (rozgrzewek się nie wypisuje); Iso10 = trzymanie ciężaru 10 s; Ch10 = overcoming isometric 10 s, bez ciężaru.
- **Plan składa się z bloków**; blok trwa określoną liczbę treningów i zawiera też dni wolne. Trening to osobna kopia dnia z planu: można pomijać, zamieniać i dodawać ćwiczenia bez zmiany planu.
- **Poza cyklem**, ale przypisane do trwającego bloku i bez przesuwania kolejki: wolny trening, sparing (z dniami regeneracji), test maksów.
- **Test maksów** pokazuje, kiedy i jak ostatnio ćwiczono dany ruch; raport bloku porównuje maksy przed i po.
- **Do rozbudowy:** analiza progresu z uwzględnieniem rzeczywistych przerw, dni odpoczynku i trzymania się planu. Dane zapisywane od początku: godzina każdej serii i kopia planu w treningu.
- **Progresja** ustawiana przy ćwiczeniu w bloku: o ile kg, po ilu udanych sesjach z rzędu (dla MAX: od ilu powtórzeń w każdej serii). Trening proponuje nowy ciężar osobno dla P i L, użytkownik zatwierdza.
- **Zdjęcia ćwiczeń** zmniejszane w telefonie i trzymane w Firestore (kolekcja `photos`), bo Firebase Storage wymaga płatnego planu.
- **Rozgrzewka** ustawiana w planie jako % ciężaru roboczego × powtórzenia; trening przelicza ją na kg od słabszej ręki: jeden ciężar dla obu.
- **Dwa tryby:** realizacja treningu maksymalnie prosta i czytelna na telefonie; układanie planu może być rozbudowane, bo odbywa się głównie na komputerze.
- **Wysyłanie planu:** blok zakodowany w samym linku (`#/import/…`); odbiorca dostaje niezależną kopię. Bez wyników, ciężarów i zdjęć.
- **Doradca testów** (`src/advice.ts`): proponuje, który maks i kiedy sprawdzić. Priorytety bloku: początek, połowa i koniec bloku albo gdy ciężary robocze wzrosły o ≥5%; pozostałe: koniec bloku lub po 84 dniach. Minimum 28 dni między testami (14 na końcu bloku), 2 pełne dni wolnego od danego kierunku, nie w regeneracji po sparingu. Cel = ostatni maks + przyrost ciężarów roboczych (maks. 10%), co najmniej jeden skok.
- **Edytor planu na komputerze** to tabela: sesje z góry na dół, ćwiczenia jako wiersze, po prawej kolumny mięśni z liczbą serii i oceną na bieżąco (`src/analysis.ts`). Ćwiczenie ma mięśnie główne (cała seria) i poboczne (pół serii). Zakresy tygodniowe: priorytet od 5 serii przy pracy siłowej lub od 10 przy masie, pozostałe od 3; górna granica 15 / 20. Siła ≤5 powt. lub ≤12 s, masa ≤15 powt. lub ≤45 s.
- **Rola ćwiczenia w bloku:** progres / utrzymanie / rehab. Domyślnie z priorytetów bloku. **Utrzymanie = mniej serii, nie zakaz dokładania:** progresja działa we wszystkich rolach poza rehabem; rehab nie liczy się do objętości.
- **Prognoza** (`src/forecast.ts`) idzie po kolejce bloków: y = a + b·ln(1+tygodnie), a zegar biegnie tylko w blokach rozwijających dany kierunek; przy utrzymaniu linia jest płaska. Bez własnego trendu przyjmuje 5% na 8 tygodni, nigdy więcej niż 10% na 8 tygodni.
- **Baza ćwiczeń** trzyma ćwiczenie i mięśnie; o sile, masie, iso i Ch decyduje zapis serii w planie (`3x5`, `3x10-13`, `4x10s`, `Ch10`, `3xMAX`).
- **Waga ćwiczenia w sesji:** dwa pierwsze 100%, kolejne 90 / 80 / 70%, opcjonalne ×0,5, rehab 0. Ćwiczenie priorytetowe (★) jest na progres i powinno być na początku.
- **Wygląd:** domyślnie jasny, szarości z przygaszonym różem i pastelami; ciemny motyw do wyboru.
- **Analiza w planie to słupki, nie siatka liczb:** przy sesji słupek na mięsień (odcinek = ćwiczenie, blady = mięsień poboczny, wspólna skala bloku), na górze tydzień ze strefą „w sam raz”.
- **Jak idzie (`status.ts`):** ocena z ostatnich 8 tygodni: najlepszy wynik ostatnich sesji (do 3) wobec wcześniejszych, ciężar razem z powtórzeniami; >+1% rośnie, <−3% spada, od 3 sesji. Werdykt liczą ćwiczenia na progres, utrzymanie ma się tylko trzymać, rehab pominięty. Podpowiada przyczynę: opuszczone treningi, zmęczenie, stagnacja.
- **Ćwiczenie w bazie** ma: z ciężarem / bez ciężaru oraz możliwe rodzaje serii; plan przyjmuje tylko te. **Progresję ustawia się wyłącznie w planie** ; rehab jej nie ma, a ćwiczenia bez ciężaru mają ją tylko po wybraniu. Facepull na gumie i na maszynie to dwa osobne ćwiczenia.
- **Rodzaj progresji** wybiera się w planie przy ćwiczeniu: ciężar / powtórzenia do góry zakresu, potem ciężar / powtórzenia / czas / bez progresji (tylko te, które pasują do rodzaju serii). Ćwiczenie bez ciężaru domyślnie jest na utrzymanie, ale można mu ustawić powtórzenia lub czas.
- **Notatka do ćwiczenia:** „+ Notatka” w otwartym ćwiczeniu; ostatnia (z datą) pokazuje się przy następnym wykonaniu tego ćwiczenia, a każda jest widoczna w Historii.
- **Progresja „według zapasu”:** po ukończonym ćwiczeniu jedno dotknięcie (zapas 3+ / 1–2 / ledwo / ból). Komplet z zapasem 1–2 = dokładamy, 3+ = podwójnie, ledwo lub drobny brak = ten sam ciężar, brak ≥20% powtórzeń = ok. −5%, ból = nic nie dokładamy (przy każdym rodzaju progresji).
- **Dokładanie domyślnie w % (2,5%)**, zaokrąglone do najmniejszego kroku ciężaru ćwiczenia, minimum jeden krok; w planie można wybrać stałe kg.
- **Na czym się skupiam (`focus.ts`):** w edytorze bloku słabe ogniwa z maksów (dystans do celu, tempo wzrostu wobec innych, różnica rąk; nigdy surowe kg między ćwiczeniami), wybór kierunków zamiast wpisywanych priorytetów i ocena na żywo, czy plan je realizuje (5–15 serii tygodniowo, co najmniej 2 razy w cyklu, na początku sesji, rola progres).
- **Plan = blok** (w interfejsie tylko „plan”). Edytor to sama definicja; aktywny plan wybiera się na liście planów (jeden naraz; zastąpiony kończy się sam, jeśli był trenowany). Start treningu to kreator na telefon: co → który dzień → gdzie → start; odpowiedziane kroki zwijają się do jednej linii z „Zmień”.
- **Maksy** mają własną zakładkę: historia każdego ćwiczenia, ręczne dopisywanie i poprawianie z datą, podpowiedzi kiedy testować. **Trening wstecz** dopisuje się w Historii: data, plan i dzień albo wolny; bez timerów i podpowiedzi, kolejkę dni przesuwa tylko, gdy w planie nie ma nowszego treningu. Ustawienia są pod przyciskiem na ekranie Trening.
- **Postęp** pokazuje: jak idzie i plan a rzeczywistość (Podsumowanie), wykres z prognozą i przyrosty (Siła), tygodnie wobec planu (Aktywność). Rozjazd liczony jest wobec obecnej definicji planu. **Szacowany maks** = ostatni test × zmiana siły w seriach roboczych od testu (inne ćwiczenia tego kierunku za połowę, najwyżej −10/+12%); od niego startuje prognoza. Tempo ok. 5% na 8 tygodni uznajemy za dobre.
- **Prognoza** to krzywa y = a + b·ln(1 + tygodnie rozwijania) dopasowana do maksów (nowsze ważą więcej). Im mniej przyrostów, tym bardziej tempo opiera się na innych ćwiczeniach użytkownika, a bez nich na typowym 5% na 8 tygodni. Sięga co najmniej 12 tygodni, także bez planu.
- **Cele** (Postęp → Cele): maks na rękę z opcjonalnym terminem. Realizacja to część drogi od wyniku przy ustawieniu celu do celu; prognoza mówi, kiedy cel padnie i czy przed terminem. Osiągnięte cele zostają na liście. Cele nie są wysyłane z planem.
- **Sparing i ćwiczenia tego samego dnia** to dwa wpisy z tą samą datą; ze sparingu przechodzi się od razu do ćwiczeń z tego dnia. Ćwiczenia w dniu sparingu nie skracają regeneracji.
- **Pulpit** to ekran startowy: następny dzień planu z przyciskiem startu (kreator pyta wtedy tylko o miejsce), tydzień, plan i ocena, cele, ostatnie maksy, ostatni trening. „Coś innego” otwiera pełny kreator (`#/start`). Dolny pasek: Pulpit zamiast Trening.
- **Plan nie ma długości.** Trwa, dopóki użytkownik nie wybierze innego. Powrót do planu po ponad 7 dniach zaczyna go jako nowy przebieg. Test maksów priorytetów co 8 tygodni, pozostałych kontrolnie co 12. Prognoza zakłada dalsze trenowanie obecnym planem, zaplanowane plany nie mają dat.
- **Test maksa tylko na oznaczonych ćwiczeniach** (Baza: „Sprawdzam na nim rekord”; domyślnie te już testowane albo z „maks” w nazwie). Test może być na innym ćwiczeniu niż trening, łączy je kierunek siły. Dla rozwijanego kierunku bez takiego ćwiczenia aplikacja pyta w Maksach, na czym go testować.
- **Baza** jest podzielona na kierunki siły (zwijane grupy, szukanie, filtry: w planie, do testu maksa, ukryte). Najmniejszy krok ciężaru nie jest cechą ćwiczenia: „Zaokrąglaj do” ustawia się przy progresji w planie, domyślnie 0,5 kg.
- **Każdy kierunek siły ma kolor i ikonę** (`src/Dir.tsx`, zmienne `--dc0…7`), te same w całej aplikacji; zamiast ikony ćwiczenie pokazuje swoje zdjęcie, jeśli je ma. Ikonie zawsze towarzyszy tekst.
- **Cele mają własną zakładkę** na dolnym pasku (`#/cele`); stary adres `#/postep/cele` też działa.
- **Backpressure rozdzielony na „Back drag” i „Kąt łokcia”**, a „Plecy / drag” nazywa się „Plecy”. Stare dane i linki są czytane na nowe nazwy (`modern` w `src/seed.ts`); Baza pyta, do której części należy każde dawne ćwiczenie backpressure. „Backpressure” w priorytetach starego planu oznacza obie części.
- **Liczba serii i typ to osobne pola** w planie (tabela i edytor). Typy: 10, 8, 5, MAX, Ch10, Iso10, same serie; inne powtórzenia, zakres i czas wpisuje się w edytorze. Zmiana typu nie rusza liczby serii. Zastępuje zapis skrótowy `3x5`.
- **Nie ma oznaczeń HARD/MEDIUM.** To samo ćwiczenie z tym samym typem serii ma jedną historię ciężarów; stare oznaczenia w danych są pomijane.
- **Ciężar na start** ustawia się w planie jako % maksa albo kilogramy; działa na pierwszy raz w tym planie (i miejscu), potem prowadzi progresja. W treningu przy ciężarze widać, jaki to **% maksa**. Gdy w tym miejscu nie było testu, liczy się test z innego miejsca (decyzja użytkownika), a gdy nie ma żadnego, maks z własnych serii do 12 powtórzeń na tym samym sprzęcie. Pod ciężarami widać, skąd jest maks: miejsce i data albo „wyliczony z serii”. W wysłanym planie zostają procenty, kilogramy nie.
- **Ciężar jest podpowiadany zawsze, gdy da się go policzyć.** Bez ustawienia w planie pierwszy raz to zwykły procent dla danych serii (5 powt. 80%, 8 powt. 70%, więcej 65%, MAX 70%, Iso 75%) z maksa ćwiczenia, a bez niego z maksa szacowanego z innych jego serii.
- **Kilogramy nie przenoszą się między ćwiczeniami** (inne rączki i wyciągi), a gdy ciężar zależy od miejsca, także między miejscami. Maks i podpowiedzi są tylko z tego samego ćwiczenia.
- **Ocena planu** (`src/rating.ts`): wynik 0–10, trzy najważniejsze poprawki i obszary: cel, ilość pracy, regeneracja, równowaga, rodzaj pracy, układ sesji, progresja, porównanie z ostatnimi 4 tygodniami. Przy ćwiczeniach w planie i na Pulpicie widać ciężar na najbliższy raz.
- **Rozgrzewka:** aplikacja podpowiada ciężary, zrobioną serię zaznacza się dotknięciem. Zapisuje się z ciężarem i widać ją w historii, ale nie liczy się do progresu, objętości, rekordów ani podpowiedzi.
- **Pulpit:** każda część ma własny kształt: następny trening na pełnym kolorze kierunku, tydzień jako kółka i duże liczby, plan jako pasek z oceną, cele jako pierścienie, maksy jako kolorowe kafle.
- **Układ na komputerze** (od 900 px): menu z boku, ekrany na całą szerokość (`main.broad`). Plan pokazuje w skrócie (`PlanBrief`) kierunki, siłę/masę, serie na kierunek i dni cyklu. Baza ma jedno pudełko na kierunek i filtry z boku. Historia to tabela (`History.tsx`) z filtrem ćwiczenia i zmianą ciężaru. Maksy i cele mają wykres z prognozą w każdej karcie. Karta dnia na Pulpicie ma stały kolor motywu, kierunki widać tylko na ikonach.
- **Jeden system wyglądu** (zastępuje wcześniejsze „każda część ma własny kształt” i kolorowe pasy): białe karty na jednej siatce, nagłówek zawsze w tym samym miejscu, główny przycisk w nagłówku ekranu, listy w równych liniach. Kolory: szarości i jeden róż (siła/masa/wytrzymałość to trzy odcienie, prawa ręka róż, lewa szara). Kolor kierunku tylko na ikonce.
- **Ocena planu** liczy osobno **siłę** i **masę** (`effect.ts`), bo badania pokazują inne zasady. Siła: ciężkie serie w danym kierunku, szybkie nasycenie, liczy się częstość i początek sesji. Masa: wszystkie serie na mięsień (pomocnicze za pół), prawie dowolny ciężar, im więcej serii tym lepiej, kolejność i częstość bez znaczenia. Plan ma cel (siła / siła i masa / masa), który zmienia wagi. „Co da najwięcej” sprawdza małe zmiany jedna po drugiej i pokazuje efekt przed i po. Źródła są w aplikacji pod „Skąd te zasady”; dokładne progi to nasze przybliżenie.
- **Progres z badań** (źródła w `Why.tsx`, w aplikacji „Skąd te zasady”): krzywa logarytmiczna; typowe tempo ok. 9% w pierwszym roku (trójboiści 7,5–12,5%), własne najwyżej 30% rocznie; zakres prognozy wychodzi z błędu testu maksa (4,2%) poprawionego własnym rozrzutem i mieści ok. 2 wyniki z 3; zmiana maksa poniżej 4,2% jest opisana jako „w granicy błędu testu”; cel z terminem pokazuje szansę w procentach.
- **Ustawienia** są zakładką w menu (inicjał konta), na górze widać, kto jest zalogowany, i „Wyloguj”. **Zaczęty trening** można usunąć z pulpitu i na dole ekranu treningu; pytanie mówi, ile serii przepadnie.
- **Szacowany maks na dziś** (`estimateMax`) widać na karcie maksa: ostatni test powiększony o przyrost serii roboczych od tego testu. Wpisany maks zmienia tylko test.
- **Jedna miara:** zakres serii na mięsień zależy od celu planu (siła 5–15, siła i masa 8–18, masa 10–20) i jest ten sam w tabeli mięśni i w ocenie; kolejność ćwiczeń liczy się tylko do siły. **% maksa** wszędzie od maksa szacowanego na dziś z tego samego ćwiczenia. **Sparing** liczy się do obciążenia: ocena planu, wykres tygodni, termin testu, ocena postępu. **Zapas** z „Jak poszło” trafia do oceny postępu przy seriach na masę. Postęp ma trzy widoki (Ocena, Wyniki, Serie); szczegóły planu są tylko w jego raporcie.
- **Podsumowanie tygodnia** na pulpicie: same fakty (treningi, serie, sparingi, nowe maksy, co urosło, stoi, spadło, ból), bez porad. Pokazuje ostatni pełny tydzień, w niedzielę bieżący.
- **Plus i minus przy powtórzeniach i sekundach** w każdej serii (sekundy powyżej 15 co 5). Puste pole: pierwsze dotknięcie wpisuje wynik poprzedniej serii albo ostatniego razu.
- **Słabe ogniwa usunięte** (decyzja użytkownika: sam wie, co jest słabe). Edytor planu ma tylko wybór celu i kierunków; cele w kg wpisuje się w zakładce Cele.
- **Pulpit zaczyna się od planu:** nazwa, który tydzień, od kiedy, ile treningów i jak idzie; dopiero pod nim dzisiejsza sesja.
- **Kółka:** cele (pulpit: zewnętrzne prawa, wewnętrzne lewa) i realizacja tygodnia. **Maksy to jeden wykres** ze wszystkimi ćwiczeniami naraz (kolor = kierunek, przerywana = lewa ręka), na pulpicie i w Maksach; wykres z prognozą zostaje tylko przy celach.
- **Ostatni trening** na pulpicie: jednym zdaniem, jak wszedł (wobec poprzedniego razu, niepełny, z bólem), a pod nim co było zrobione.
- **Pasek serii w ostatnim treningu:** jeden odcinek na zaplanowaną serię: zielony = cel zrobiony obiema rękami, bursztynowy = za mało powtórzeń lub sekund, szary = nie zrobiona. Pominięte ćwiczenia z planu też są na liście.
- **Krótszy pulpit:** podsumowanie poprzedniego tygodnia jest zwinięte w karcie „Ten tydzień” (na komputerze rozwinięte), maksy to wykres z krótką legendą. Wykres maksów domyślnie pokazuje jedną rękę, ćwiczenia z jednego kierunku mają różne odcienie. Paski serii są też w Historii.
- **Ocena planu jest na samej górze edytora** i zmienia się na bieżąco podczas układania.
- **Role ćwiczeń:** Progres = siła, **Hipertrofia** = masa (własny zakres 10–20 serii na mięsień, 6–15 powtórzeń, najpierw powtórzenia, potem ciężar; kierunek z samą hipertrofią nie jest oceniany za siłę ani liczony do prognozy maksa), Utrzymanie, Rehab.
- **Mięśnie dzień po dniu:** w edytorze mapa mięśnie × dni cyklu (liczba serii). Każdy dzień ma kolumny Siła i Hipertrofia (na telefonie wybór), tak samo sesja. Nazwa planu jest edytowana w nagłówku. Siła to ciemny odcień, hipertrofia jasny. Nakładanie ma osobne kolory (na mapie pasek pod liczbą), wszędzie tak samo (mapa, tabela sesji, wybór ćwiczenia): czerwony = ciężko dzień po dniu, żółty = pracuje też dzień obok (od 2 serii), bez koloru = świeży; ostatni dzień styka się z pierwszym. Pusta sesja pokazuje, co jest świeże, a co zmęczone.
- **Superserie:** ćwiczenia obok siebie w dniu można połączyć (tabela: „+ superseria” pod przerwą, telefon: edycja ćwiczenia, w treningu: „Więcej” → zmiana serii). W treningu po serii otwiera się kolejne ćwiczenie bez przerwy, a przerwa rusza po całej rundzie. Rozsunięte ćwiczenia przestają być superserią.
- **Serie skuteczne:** jedna seria liczy się osobno dla siły i dla hipertrofii (3×5 = 3 i 2,5; 3×10 = 1,5 i 3; 3×Iso10 = 3 i 1, bo trzymania budują mało mięśnia; wartości `heavySet`/`sizeSet` to nasze szacunki na podstawie badań z `Why.tsx`). Nazwy ciężkie/średnie/lekkie opisują obciążenie, nie efekt. Ciężko dzień po dniu to ostrożność ze względu na ścięgna, nie dowiedziona strata. Superseria na ten sam mięsień dostaje uwagę w ocenie.
- **Test maksów to nie trening:** na pulpicie nie liczy się do tygodnia ani jako ostatni trening; Historia domyślnie pokazuje same treningi, testy i sparingi są pod przełącznikiem.
- **Rodzaje treningu** (Plan → Metody treningowe): lista rodzajów serii (5, 8, 10, 8–12, MAX, Iso10, Ch10, same serie), każdy z przerwą, ciężarem na start i progresją; można zmieniać, dodawać i usuwać. To zasady ogólne: działają we wszystkich planach, dopóki ćwiczenie nie ma własnej. Zmiana listy nie rusza powtórzeń w istniejących planach. MAX domyślnie dokłada od 10 powtórzeń w każdej serii.
- **Progresja w planie** ma własną kartę (jedna zasada na te same serie tego samego ćwiczenia, wspólna dla sesji): zasada, najbliższy ciężar, za 8 tygodni przy samych udanych sesjach i realnie. Zasada szybsza niż prognoza z zapasem = „za szybka”, z propozycją wolniejszej (`src/outlook.ts`).
- **Progresja „serie, potem ciężar”:** po udanej sesji jedna seria więcej (np. 3×5, 4×5, 5×5), po dojściu do celu serie wracają do liczby z planu, a ciężar rośnie. Liczbę serii trening ustawia sam, obie ręce idą razem; nieudana sesja = to samo jeszcze raz.
- **Zmęczenie w progresji:** rodzaj „Jak ciężko poszło” (dawniej „Według zapasu”) decyduje na podstawie oceny po ćwiczeniu; każdą inną progresję kilogramów można z nią połączyć: komplet zrobiony „ledwo” = nic nie rośnie.
- **Cel między testami:** szacowany maks na dziś liczy się z serii roboczych od ostatniego testu: to samo ćwiczenie w całości, a bez niego ćwiczenia na te same mięśnie (najwyżej połowa przyrostu, mniej przy częściowym pokryciu mięśni; to nasz szacunek). Pierścień celu pokazuje test pełnym kolorem i szacunek bladym, wykres ma drogę od testu do dziś, a „Skąd” wymienia ćwiczenia. „Osiągnięty” daje tylko test.
- **„Realnie” w progresji:** serie zaczynane poniżej możliwości z maksa (ok. 83% przy 5 powt., 77% przy 8, z jednym powtórzeniem zapasu) najpierw je doganiają, potem rosną w tempie maksa; nigdy więcej niż daje sama zasada. Gdy własne wyniki stoją, liczą się one, nie maks.
- **Progresje to lista** (Plan → Metody treningowe → Schematy progresji): nazwane zasady ustawia się tylko tam. Przy ćwiczeniu i przy rodzaju treningu wyłącznie się wybiera z listy; zmiana na liście działa wszędzie, gdzie jest wybrana. Wybór domyślnej nie zapisuje się przy ćwiczeniu. Dawne własne zasady działają dalej jako „Ustawiona ręcznie”.
- **Co buduje maks:** karta maksa i celu wymienia ćwiczenia aktywnego planu, które trenują jego mięśnie: udział (serie na tydzień × przeniesienie), wzrost na 4 tygodnie z ostatnich 8 i maks za 8 tygodni. Tempo prognozy bierze się z tego wzrostu (najwyżej 10% na 8 tygodni, w 1/3 wyrównane zwykłym tempem), a nie z testów: testy są rzadkie, więc tylko potwierdzają lub poprawiają poziom (karta maksa porównuje ostatni test z szacunkiem sprzed niego, `confirmed`). Tempo z testów liczy się tylko, gdy brak danych z treningów; to samo ćwiczenie ma pierwszeństwo, inne liczą się najwyżej w połowie (`builders`, `builtPace`).
- **Skąd prognoza ciężaru:** karta Progresja pokazuje obecny maks ćwiczenia, ciężar realny i najwyższy za 8 tygodni oraz „Skąd to?”: maks (test, szacunek z treningów lub z ciężaru na start) → ile pozwala przy tych powtórzeniach → od czego zaczynasz → pewny poziom → udane dokładania → wynik (`Pace.why`). Liczę sesja po sesji (`likely`): do pewnego poziomu każda sesja dokłada, wyżej udaje się coraz mniejsza część, przy górnej granicy żadna.
- **Miejsca a prognozy:** ciężar w treningu bierze się tylko z danego miejsca, ale prognoza bez maksa w tym miejscu używa najnowszego z innego (`maxAnywhere`, z podpisem skąd), a treningi z innych miejsc przesuwają szacunek maksa swoim procentowym wzrostem.
- **Czas, potem ciężar** (`hold`, tylko iso z ciężarem): co udaną sesję trzymanie dłuższe o `by` s (domyślnie 2) aż do `goal` (15 s), potem +kg i powrót do czasu z planu; jedna krótsza seria = ten sam krok jeszcze raz. Zapisana lista progresji dostaje nowe gotowe pozycje, ale nie te z niej usunięte (`offered`).
- **Bez dźwięków:** apka nie używa dźwięku w ogóle, żeby nie zatrzymywać muzyki z innych aplikacji; timery widać na ekranie (na Androidzie także wibracja).
- **Ocena ręki:** „Jak poszło?” jest wspólne, a „Każda ręka inaczej?” rozdziela je na prawą i lewą (`efforts`); wtedy każda ręka ma progresję po swojemu. Wspólna jest tylko liczba serii („Serie, potem ciężar”): decyduje słabsza ocena.
- **Timer iso:** osobny przycisk dla prawej i lewej, każda z własnym czasem i ciężarem. Ręce są zajęte, więc timer leci sam do końca i dopiero potem pyta: „Wytrzymane” albo „Nie”. „Nie” zapisuje 0 s i czas, który był celem (`SetLog.aim`), a progresja powtarza ten sam krok. Seria odhacza się sama po obu rękach (`SetLog.timed`), więc jedna może zaliczyć, a druga nie.
- **Następnym razem:** w Historii pod najnowszym wynikiem każdego ćwiczenia (osobno dla miejsca, jeśli ma to znaczenie) widać, co będzie w kolejnej sesji i dlaczego; liczone tą samą regułą co propozycja w treningu (`nextTime`).
- **Czas treningów:** od „Zacznij” do „Zakończ” (`minutesOf`; poza 5 min – 4 h i dopisane później nie liczą się). Widać go w Historii przy treningu i w Postęp → Aktywność: sumy, tygodnie, ile zwykle trwa dany trening i jedna seria (`timeSpent`).
- **Zmiany w planie (`changes.ts`):** dziennik liczony z kopii planu w treningach (`Workout.plan`), bez osobnego zapisu, więc działa też wstecz. Łapie zmianę serii i powtórzeń, progresji, przerwy, roli, zamianę, dodanie i usunięcie ćwiczenia oraz zejście z ciężaru o 4%+ na wszystkich rękach. Ocena po 4 sesjach (do 6): najlepsze z 3 ostatnich wobec 3 sprzed zmiany; >1% pomogło (przy innej liczbie powtórzeń >3%), <−3% gorzej. Powód: `Block.why`. „Co zadziałało” liczy tylko zmiany pojedyncze. Znacznik jest też na wykresie ciężarów.
- **Testy planu (`Block.tests`):** każdy plan ma listę ćwiczeń, na których sprawdza maksa; mogą być spoza planu. Bez listy apka proponuje po jednym na rozwijany kierunek (ostatnio testowane). To miara planu: ocena planu to średnia ich zmiana od startu (`measures`: test, a między testami szacunek z serii; ćwiczenie bez maksa z samych serii, w %). Lista decyduje też o terminach testów, idzie też z kopią i linkiem.
- **Ocena planu w czasie:** od drugiego takiego samego treningu, potem każdy ją poprawia. Pewność: mała, od 4 sesji średnia, od 3 tygodni i 4 sesji duża; wcześniej nic nie nazywa porażką. Szacunek maksa bierze wtedy krótszy okres startowy (14, 7, 4 dni albo sam pierwszy trening).
- **Długość planu (`Block.weeks`, domyślnie 8):** apka proponuje, użytkownik zatwierdza. Skrócenie (do bieżącego tygodnia + 1): plan stoi, spada albo przestał rosnąć, przy dużej pewności oceny i co najmniej 70% wykonania, gdy zostało ponad 2 tygodnie. Wydłużenie o 2 tygodnie (najwyżej 16): w ostatnich 2 tygodniach, gdy ocena jest dobra i najnowsze wyniki dalej biją wcześniejsze (`fresh`). Po odpowiedzi cisza przez 10 dni; zmiany są w raporcie (`Block.lengths`). W ostatnim tygodniu testy planu stają się zalecane (`length.ts`).
- **Raport JSON (`report.ts`, Ustawienia → Zarządzanie danymi):** krótki zrzut do przekazania dalej: aktywny plan z oceną i stanem ćwiczeń (rośnie, stoi), podpowiedzi teraz i wcześniej z powodami i wyborem, każda następna sesja planu z ciężarem i tym, co się zmieni (`ahead.ts`, te same słowa co w Historii), treningi z 30 dni, 15 ostatnich celów i 15 ostatnich maksów. Bez imienia, maila i identyfikatorów; nie służy do wczytywania (od tego jest kopia zapasowa).
- **Proporcje (`Settings.ratios`, `ratios.ts`, ekran Cele i Pulpit):** jedno ćwiczenie to 100%, inne mają cel w % jego maksa, osobno dla każdej ręki. Liczone z maksów; szacunek z treningów tylko wtedy, gdy mają go oba ćwiczenia. Porównanie ze stanem sprzed 90 dni (albo najstarszym znanym): bliżej lub dalej od celu od 1 punktu, w normie do 3 punktów.
- **Słabe ogniwa (`weak.ts`):** ćwiczenia ponad 3 punkty poniżej celu proporcji (liczy się słabsza ręka), najdalsze pierwsze. Gdy odstają wszystkie, to baza wyprzedza; gdy wszystkie są ponad cel, słaba jest baza. Dla planu po jednym kroku na ćwiczenie: dodaj, zmień na progres, drugi raz w cyklu, +1 seria (do 10 serii na tydzień i nie ponad limit mięśnia); mocne na utrzymanie. „Ułóż plan pod proporcje” robi kopię planu z tymi zmianami, obecnego nie rusza.
- **Pomiary (`Settings.body`, `body.ts`, Postęp → Pomiary ciała, kafel na Pulpicie):** waga, biceps i przedramię osobno dla ręki, opcjonalnie nadgarstek, klatka, pas. Jeden wpis na dzień, zmiana względem stanu sprzed 90 dni, bez kolorów, bo więcej nie zawsze znaczy lepiej.
- **Wygląd „Kafle” (`src/tiles.css`, zastępuje wcześniejsze opisy wyglądu, kółek i zakładek):** kolorowe, zaokrąglone kafle na szarym tle, duże zwężone liczby, czcionka Archivo (w paczce, działa offline). Kafel wygląda tak samo w jasnym i ciemnym motywie; wybrana opcja jest zawsze wypełniona.
- **Podział aplikacji (decyzja użytkownika, zastępuje wcześniejsze układy menu):** Dziś = działanie, Plan = przygotowanie, Historia = zapis, Postęp = analiza, Ustawienia = konfiguracja aplikacji. Każda funkcja ma jedno podstawowe miejsce, gdzie indziej najwyżej skrót.
- **Menu ma 4 pozycje:** Dziś; Plan (Moje plany, Baza ćwiczeń, Metody treningowe: Rodzaje treningu | Schematy progresji); Historia (filtry: Wszystko, Treningi, Testy maksów, Sparingi); Postęp (Podsumowanie, Siła: Wyniki robocze | Maksy, Aktywność, Proporcje, Cele, Pomiary ciała). Ustawienia bez zakładek: konto, wygląd, miejsca, zarządzanie danymi; na telefonie wejście przez kółko z inicjałem na każdym głównym ekranie („Wstecz” wraca tam, skąd się weszło), na komputerze na dole menu.
- **Poziomy nawigacji:** menu = obszar, zakładki (`Sub`) = kategoria, mały przełącznik (`Part`) = trzeci poziom, okno = krótkie dodanie lub zmiana. Trzeci poziom wygląda inaczej niż drugi: tekst z podkreśleniem zamiast wypełnionego paska. Zakładki na telefonie to jeden przewijany rząd (`Strip`); gdy coś się nie mieści, na brzegu jest ciemna strzałka, a dotknięcie przewija dalej. Nagłówek i menu pokazują obszar nadrzędny także na podstronach; zakończony trening należy do Historii. Długie karty są na telefonie zwinięte (`Fold`). Stare adresy działają.
- **Długie ekrany:** na górze podsumowanie, reszta w zwiniętych sekcjach, a zwinięta sekcja mówi jednym zdaniem, co jest w środku. Raport zwija szczegóły także na komputerze. Maksy mają trzy części z nagłówkami: Rekordy, Wykresy, Co testować.
- **Jakość planu** ocenia zapisany plan, **Raport** to, co z niego wyszło, **Podsumowanie** w Postępie to efekty treningu. Słowa „Ocena” nie używamy jako nazwy zakładki.
- **Ekran Dziś:** żółty kafel z sesją, obok małe kafle: tydzień, plan (propozycja długości osobno pod nimi, tylko gdy jest), słabe ogniwo, pomiary; niżej szczegóły tygodnia, cele, proporcje, maksy, ostatni trening.
- **Mało naraz (decyzja użytkownika, zastępuje dłuższe opisy pulpitu i edytora):** na ekranie zostaje to, co potrzebne od razu, reszta jest pod „Szczegóły” (`More` w `ui.tsx`). Dziś to tylko kafle; tydzień dzień po dniu i ostatni trening są w Postęp → Aktywność (`src/Week.tsx`).
- **Trening:** pasek ćwiczeń na górze, bieżące ćwiczenie zawsze pierwsze, pod nim „Dalej” i „Zrobione” (kolejność tylko w CSS `order`). Kafel ręki ma ciężar, ostatni wynik i podpowiedź; maks i progresja są pod „Więcej”.
- **Edytor planu** ma części: Sesje (z oceną w jednej linii), Założenia, Progresja, Jakość, Raport (co z planu wyszło). Część jest w adresie: `plan/<id>/<część>`. **Historia na telefonie** to zwinięta lista, otwarty jest najnowszy trening.
- **Jedna zakładka = jedna paleta (decyzja użytkownika, zastępuje wszystkie wcześniejsze zasady kolorów).** Dziś i trening są żółte, Plan z bazą i raportem zielony, Historia niebieska, Postęp fioletowy, ustawienia szare. Wszystko na ekranie to odcienie tego jednego koloru, od `--t1` (najbledszy) do `--t7` (prawie czarny): tło, kafle, paski tytułów, przyciski, wykresy, ikony kierunków. Paletę ustawia klasa `at-*` na `body` (`main.tsx`), role są w `tiles.css`; w komponentach nie ma własnych kolorów. Prawa ręka to odcień ciemniejszy, lewa jaśniejszy, zawsze z podpisem. Im cięższa praca, tym ciemniej. Wyjątkiem są statusy, patrz niżej.
- **Progresję ustawia się tylko w jednym miejscu: Plan → Progresja (decyzja użytkownika, zastępuje wybór przy ćwiczeniu).** Zasada jest wspólna dla sesji z tymi samymi seriami, więc w Sesjach zostaje sama rola: Siła (dawniej „Progres”), Hipertrofia, Utrzymanie, Rehab. Lista obejmuje też ćwiczenia „Bez progresji”, żeby dało się ją włączyć.
- **Statusy mają własne kolory, niezależne od zakładki (decyzja użytkownika):** zielony = dobrze, bursztynowy = uwaga, czerwony = źle lub błąd (`--ok`, `--warn`, `--bad` i blade tła `--*-bg`), zawsze ze znakiem albo słowem. Dotyczy werdyktów, zmian ▲▼, pasków serii i nakładania mięśni (czerwony = ciężko dzień po dniu, żółty = pracuje też dzień obok, świeży bez koloru).
- **Mało kolorowych powierzchni:** karty i ich tytuły są białe, mocny odcień `--t4` ma tylko główna rzecz na ekranie (dzisiejszy trening, aktywny plan) i to, co wybrane; najciemniejszy ma główny przycisk.
- **Telefon to dziennik treningowy, komputer to centrum zarządzania (decyzja użytkownika).** Te same dane i komponenty, inna kompozycja od 900 px (`useWide`). Zmiany układu na komputer nie ruszają telefonu.
- **Szkielet na komputerze:** menu 200 px, można je zwinąć do 76 px (samo jest wąskie poniżej 1200 px) | kolumna drugiego i trzeciego poziomu (`.subnav`, rysuje ją `Sub`) | treść. Tło prawie neutralne, kolor zakładki to tylko akcent. Karty 12 px, kontrolki 36 px, przyciski na szerokość treści, panele analizy przyklejone przy przewijaniu.
- **Lista i szczegóły:** Plan = lista planów w kolumnie, obok karta wybranego planu z wejściami do części; cykl widać dopiero po otwarciu planu, od widoku „Cały cykl” (decyzja użytkownika). Historia = lista treningów | wybrany trening (jest w adresie `historia/<id>`); po wybraniu ćwiczenia jest wykres i tabela sesji do porównania, testy maksów to jedna tabela po dacie. Siła (Wyniki robocze i Maksy): prosta lista (`LiftList.tsx`: nazwa i jedna liczba) | na starcie „Ogólnie” = wszystkie ćwiczenia razem, po kliknięciu tylko to jedno ćwiczenie; bez rozwijanego menu (decyzja użytkownika). Na telefonie Wyniki robocze wyglądają jak Maksy: tabela Ćwiczenie | Prawa | Lewa ze zmianą, dotknięcie rozwija wykres i prognozę pod wierszem (decyzja użytkownika). W Maksach na telefonie prognoza też jest w rozwiniętym ćwiczeniu, bez osobnej karty. Proporcje i Cele na telefonie i komputerze (także Cele na pulpicie) mają ten sam wykres (`Columns.tsx`): słupki w kg, teraz obok celu, pod nimi ile brakuje, bez procentów na wykresie. Na pulpicie nie ma kafelka „Słabe ogniwo” (decyzja użytkownika), a telefon pokazuje te same informacje co komputer: tydzień, efekty planu, waga, cele, wykres maksów. W Proporcjach pod nim „Skąd te cele” (procenty) i „Jak to wyrównać”. Maksy = lista rekordów | wybrane ćwiczenie (rekordy, wykres z prognozą, za 4/8/12 tygodni, co buduje maks, wyniki testów), pod spodem terminy testów. Zrobiony trening otwiera się do czytania, formularz jest pod „Popraw” (`trening/<id>/popraw`).
- **Edytor na komputerze:** dni cyklu | jedna sesja | ocena i mięśnie. „Cały cykl” to zwarte porównanie dni treningowych bez pól (`CycleBoard`), kliknięcie otwiera edytor sesji. Rzadsze akcje dnia są w menu „⋯”. Ćwiczenie można przeciągnąć na dzień z listy. Poniżej 1360 px analiza schodzi pod sesję, poniżej 1100 px dni są nad nią. „Opcjonalne” i superseria pokazują się po najechaniu na wiersz albo gdy są włączone.
- **Audyt komputera (decyzja użytkownika): „nie więcej paneli, lecz lepsze wykorzystanie każdego panelu”.** Style tylko dla komputera są w `src/desk.css` (po `tiles.css`), ekrany analizy w `src/DeskProgress.tsx`. Podsumowanie: liczby, siła | realizacja, postępy | problemy, tabela wszystkich ćwiczeń. Aktywność: liczby, kalendarz | tydzień, serie | czas, ostatnie treningi. Proporcje: porównanie | najsłabsze ogniwo, kolejność, co zrobić. Jakość: ocena | mocne strony | do poprawy, potem rekomendacje z powodem po kliknięciu. Baza to katalog w tabeli z filtrami nad nią. Kolor dostają tylko: wybrane, aktywne i najważniejsza liczba; pola są neutralne. Panel boczny ma 460 px i zawsze widoczny przycisk zapisu.
- **Trening na komputerze:** zegar przerwy ma stałe miejsce pod listą ćwiczeń, timer trzymania może działać w oknie. Układ: plan sesji | formularz | kontekst ćwiczenia (maks, progresja, wykres, ostatnie wyniki, `SessionSide.tsx`). Menu zostaje widoczne.
- **Wykresy:** prawa ręka ma pełne punkty, lewa puste; każdy maks ma własny kształt punktu, a na szerokim wykresie nazwę przy końcu linii.
- **Lista planów** pokazuje tylko: ocenę, treningi i serie na tydzień, średni czas, co plan rozwija i który to tydzień (`PlanFacts`). Kierunki, rodzaj pracy i dni są w środku, w części Jakość.
- **Ikona kierunku tylko raz:** w Bazie i przy wyborze ćwiczenia ma ją nagłówek grupy, nie każdy wiersz (wiersz pokazuje najwyżej własne zdjęcie). Historia jest bez ikon.
- **Historia:** każdy trening to osobne pudełko; tytuł na pasku, ćwiczenia wcięte pod nim. **Ostatni trening** to nazwa, jedno zdanie, jak poszło, i mała tabela z rękami.
- **Testy maksów w Historii (decyzja użytkownika):** przy każdej ręce duży wynik, zmiana w kg od poprzedniego testu, ile było i kiedy; „bez zmian” i „pierwszy test” też są napisane. Nagłówek dnia liczy, ile wyników poszło w górę i w dół. Pod filtrem Testy maksów wszystko jest od razu rozwinięte.
- **Maksy na telefonie:** jedna tabela rekordów (ćwiczenie, prawa, lewa, zmiana), wiersz rozwija szczegóły; pod nią wykres. Terminy testów są w jednej karcie.
- **„Stoi” (`plateau.ts`, `PlateauCard.tsx`; uproszczone Emerging Strategies, decyzja użytkownika):** każde ćwiczenie, które plan rozwija, ma w Sile słowo: ▲ rośnie (najlepszy wynik w 2 ostatnich treningach), ● sprawdzamy, ■ stoi (3 treningi bez poprawy, przy wolniejszej progresji odpowiednio więcej, albo 2 z rzędu słabsze), za mało treningów (< 3). Liczą się tylko treningi tego planu, w ostatnim miejscu, bez bólu i bez sesji przerwanych w połowie; przerwa od 21 dni zaczyna od nowa. Więcej kg to zawsze krok naprzód, przy tym samym ciężarze więcej powtórzeń. Utrzymanie i rehab są pominięte. Gdy coś stoi, na Dziś jest karta, a w Sile 3 wyjścia: jeszcze 2 treningi (`Block.holds`), zmień serie (z policzonym ciężarem na start), zamień ćwiczenie; zmiana działa w każdej sesji planu. Gdy stoją co najmniej 3 i jest to ponad połowa ocenionych, zamiast pojedynczych kart jest jedna: „Możliwe za duże zmęczenie” z radą lżejszego tygodnia (te same ciężary, połowa serii; aplikacja sama planu nie zmienia). „Lżejszy tydzień” ucisza pytania o ćwiczenia na 14 dni, „To nie zmęczenie” wraca do pojedynczych. Ćwiczenie w dwóch wersjach serii liczy się raz. Przy zmęczeniu „Pora zmienić plan” czeka. W samym treningu nic nie dochodzi. Na później: lżejszy cykl po szczycie i tabela „co na mnie działa”.
- **„Pora zmienić plan” (`shift.ts`):** tylko zdanie na Dziś, bez proponowania planu. Pokazuje się, gdy najsłabsze wobec proporcji jest coś, czego kierunku plan nie rozwija. Celowo powolne: brakuje co najmniej 8% celu, o 4 więcej niż w tym, co plan rozwija, było tak już 14 dni temu, minęły 4 tygodnie planu i albo plan przestał działać, albo zostały najwyżej 2 tygodnie. Gdy plan warto wydłużyć, milczy. „Zostaję przy tym” ucisza na 4 tygodnie (`Block.stay`).
- **Postęp → Podpowiedzi (`hints.ts`, `Hints.tsx`, prośba użytkownika):** na górze to, co aplikacja radzi teraz, z powodami w liczbach; niżej „Wcześniej”: data, rada, co wybrano, a po dotknięciu dlaczego. Rada zapisuje się dopiero razem z wyborem (`Block.answers`), nigdy samym otwarciem ekranu, żeby telefon ze starymi danymi nie nadpisał planu zmienionego na komputerze. Ćwiczenia, które ruszyły same, są odtwarzane z treningów. Dotyczy rad o planie: stoi, pora zmienić plan, długość planu.
- **Koło progresu (`cycle.ts`, `Cycle.tsx`, pomysł użytkownika: „niekończący się progres”):** główny obraz całej aplikacji na górze Postępu: proporcje i maksy → plan → treningi → efekty → zmiany (podpowiedzi) → i od nowa. Każdy etap ma jedną liczbę i prowadzi do swojego ekranu; obecny jest wyróżniony i ma jedno zdanie z przyciskiem, co dalej. Obecny etap: bez planu proporcje albo plan; są podpowiedzi → zmiany; ostatni tydzień planu → efekty; inaczej treningi. W środku numer okrążenia, czyli który to plan z treningami.
- **Ciężar do założenia (`onGrid`, `moved`, decyzja użytkownika):** każdy ciężar, który proponuje apka (progresja, prognoza, rozgrzewka, − i +), jest wielokrotnością najmniejszego skoku ćwiczenia; wpisany ręcznie zostaje, ale następny wraca na wielokrotność (29 → 30, nie 30,25). Zaokrąglenie w zasadzie nie może być drobniejsze niż skok ćwiczenia.
- **Utrzymanie na ścieżce:** idzie ścieżką siły (zapas 1–2), ale bez kroku „więcej serii”, bo utrzymanie to mniejsza objętość, a nie zakaz dokładania ciężaru.
- **Symulacja (`test/simulation.test.ts`):** wymyślona osoba robi 20 treningów tym, co wpisze apka; pilnuje, że żaden rodzaj serii nie staje na dobre. Wynikło z niej: „ledwo” nie wstrzymuje MAX ani ciężaru, po którym powtórzenia, sekundy lub serie wracają na dół; `tooHeavy` zmniejsza ciężar od razu, gdy brakuje ⅓ powtórzeń przy ciężarze, który nigdy nie przeszedł, albo 20% dwa razy z rzędu; kolejne „Zapas 3+” liczą się coraz mocniej; krok „więcej serii” trzyma osiągnięte powtórzenia minus jedno; zmniejszenie ciężaru raz na krok zaczyna liczenie poprawy od nowa.
- **Ścieżki progresji (`path.ts`, `Paths.tsx`, decyzja użytkownika):** progresję prowadzi apka. Ścieżka to kolejność schematów z listy, osobna dla siły, hipertrofii i iso (`Settings.paths`, domyślne w `DEFAULT_PATHS`); pierwsza danego rodzaju jest domyślna, inną wybiera się przy ćwiczeniu (`Exercise.paths`, prywatne, nie wychodzi w linku). Krok nigdzie się nie zapisuje: `walk` wylicza go z treningów tego planu (2 bez poprawy = następny krok, `Path.after`), przerwa 21 dni i nowy plan zaczynają od początku. Przy zmianie kroku ręka, której brakło powtórzeń, schodzi o ok. 5%. O początku decyduje najmniejszy skok wobec szacowanego ciężaru roboczego słabszej ręki (`Exercise.work`, a bez niego pierwszy ciężar w planie): do 4,5% od razu ciężar, powyżej najpierw powtórzenia (tyle, ile wart jest skok, najwyżej 6); iso zawsze od czasu. Ciężar roboczy służy tylko do doboru. Rodzaje serii mają tylko przerwę, start i cel powtórzeń MAX; dawne `Method.progression` nie jest używane (poza celem MAX). Ścieżka ustala też zapas (`Path.limit`): siła i iso 1–2, więc po „Ledwo” ciężar czeka, hipertrofia 0–1, więc rośnie dalej. „Zapas 3+” albo wyraźnie więcej powtórzeń = za lekko: skok liczony z zapasu (`tooLight`, najwyżej 15%; gdy jeden skok to więcej niż zapas, od razu 2–3 powtórzenia zamiast jednego; działa też przy zasadzie wybranej ręcznie; gdy ciężar rósł w trakcie, liczy się ostatni). Propozycje każdej progresji są od razu wpisane w trening, bez „Przyjmij” (decyzja użytkownika); pod ciężarem jest tylko, co się zmieniło od ostatniego razu i dlaczego. „Stoi” i pytanie o zmianę dopiero po ostatnim kroku; zmęczenie liczy się po dawnemu (`Plateau.stands`). Brak `progression` w planie = automatyczna; wybrany schemat zostaje na stałe.
- **Pomoc (`Help.tsx`, `#pomoc`, prośba użytkownika):** osobna zakładka opisująca działanie aplikacji w kolejności koła, reszta w zwiniętych częściach. Na komputerze w głównym menu nad Ustawieniami, na telefonie pod kołem i na górze Ustawień (dolny pasek ma zostać przy 4 pozycjach). Zmiana zasad w `plateau.ts`, `shift.ts`, `hints.ts`, `path.ts` wymaga poprawienia tekstu Pomocy.
- **Pierwszy raz bez znanego ciężaru (prośba użytkownika):** trening ma tryb szukania: próby od lekkiego ciężaru, po każdej jeden przycisk na rękę (Bardzo lekko +25%, Lekko +10%, W sam raz, Za ciężko −10%). Próby zapisują się w `warm` (n od 100), nie jako serie; `found` mówi, która ręka ma już ciężar roboczy. Gdy ciężar jest policzony ze starego maksa lub innego miejsca, albo po 21 dniach przerwy, po serii są przyciski „Za lekko” i „Za ciężko” na kolejne serie; w zwykłym treningu są pod „Więcej”.

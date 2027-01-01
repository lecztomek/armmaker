import type { ReactNode } from 'react';
import { Fold, go, Header, useWide } from './ui.tsx';

const Go = ({ to, children }: { to: string; children: ReactNode }) => <button type="button" className="inlink" onClick={() => go(to)}>{children}</button>;
const Part = ({ title, note, children }: { title: string; note: string; children: ReactNode }) => <Fold always title={title} note={note}><div className="helptext">{children}</div></Fold>;

/** How the app works, in the order of the circle from the progress screen. */
export function Help() {
  const wide = useWide();
  return (
    <main className="broad">
      <Header title="Pomoc" back={wide ? undefined : 'ustawienia'} />
      <div className="column help">
        <section className="card helptext">
          <h2>Jak działa ArmMaker</h2>
          <p>Zapisujesz treningi, a aplikacja prowadzi ciężary i mówi, kiedy coś zmienić. To koło, które się nie kończy:</p>
          <ol>
            <li><Go to="proporcje">Proporcje i maksy</Go>: co masz mocne, a co odstaje.</li>
            <li><Go to="plan">Plan</Go>: rozwija to, co odstaje.</li>
            <li><Go to="">Treningi</Go>: robisz je po kolei, ciężary są już wpisane.</li>
            <li><Go to="postep/wyniki">Efekty</Go>: co rośnie, a co stoi.</li>
            <li><Go to="postep/podpowiedzi">Zmiany</Go>: poprawiasz plan albo robisz nowy i zaczynasz kolejne okrążenie.</li>
          </ol>
          <p>Etap, na którym teraz jesteś, pokazuje koło w <Go to="postep">Postępie</Go>.</p>
        </section>
        <Part title="Pierwsze kroki" note="od czego zacząć">
          <ol>
            <li>W <Go to="cwiczenia">Bazie ćwiczeń</Go> dodaj ćwiczenia. Wpisz mniej więcej ciężar roboczy i najmniejszy skok, a zobaczysz, jak zwiększać.</li>
            <li>W <Go to="maksy">Maksach</Go> wpisz albo zrób test na 1 powtórzenie.</li>
            <li>W <Go to="proporcje">Proporcjach</Go> wybierz jedno ćwiczenie jako 100% i ustal, ile mają wynosić inne.</li>
            <li>W <Go to="plan">Planie</Go> ułóż dni i dotknij „Ustaw aktywny”. Najwygodniej na komputerze.</li>
            <li>Na ekranie Dziś dotknij „Zacznij trening”.</li>
          </ol>
        </Part>
        <Part title="Trening" note="co wpisywać">
          <ul>
            <li>Ciężar i powtórzenia są już wpisane. Popraw tylko to, co wyszło inaczej, i odhacz serię. Wtedy rusza przerwa.</li>
            <li>Procent maksa liczy się z testu w tym miejscu. Gdy go nie ma, z innego miejsca albo z Twoich serii. Obok jest napisane skąd.</li>
            <li>Pierwszy raz i nie znasz ciężaru? Wpisz lekki, zrób połowę serii, żeby się nie zmęczyć (np. 3 powtórzenia z 5), i oceń, jak byłoby przy całej: Bardzo lekko, Lekko, W sam raz albo Za ciężko. Apka ustawia następny, aż znajdzie ciężar roboczy. Dopiero wtedy robisz serie z planu.</li>
            <li>Ciężar policzony ze starego maksa albo z innego miejsca może nie pasować. Dlatego za pierwszym razem w danym miejscu i po 3 tygodniach przerwy pod ręką są przyciski „Za lekko” i „Za ciężko”: zmieniają ciężar kolejnych serii o ok. 10%. W innych treningach są pod „Więcej”.</li>
            <li>Na koniec ćwiczenia zaznacz, jak poszło: zapas 3+, zapas 1–2, ledwo albo ból. Każda ręka osobno.</li>
            <li>Po ostatniej serii oceń, jak poszło. Dopiero wtedy apka przechodzi do następnego ćwiczenia.</li>
            <li>„+ Notatka” zapisuje uwagę. Następnym razem zobaczysz ją przy tym ćwiczeniu.</li>
            <li>Zdjęcie ćwiczenia dodasz w trakcie treningu: „Więcej”, potem „+ Zdjęcie”. Zostaje przy ćwiczeniu na stałe.</li>
            <li>Miejsce ma znaczenie, bo wyciągi się różnią. Każde ma osobną historię ciężarów.</li>
          </ul>
        </Part>
        <Part title="Progresja" note="skąd bierze się następny ciężar">
          <ul>
            <li>Gdy zrobisz wszystkie serie tak, jak w planie, następnym razem jest trudniej. Gdy czegoś zabraknie, ciężar zostaje.</li>
            <li><b>Automatyczna</b> idzie po ścieżce i działa sama. Osobną mają siła, hipertrofia i iso.</li>
            <li>Na początku liczy się najmniejszy skok wobec ciężaru roboczego. Mały, np. 1 kg przy 36 kg: od razu rośnie ciężar. Duży, np. 1 kg przy 16 kg: najpierw rosną powtórzenia. W iso zawsze najpierw rosną sekundy, ale krótko, bo to praca na siłę: przy Iso8 i Iso10 do 12 s, potem więcej kg i znowu od 8 s, a gdy skok ciężaru jest duży (ponad ok. 6%), od 6 s.</li>
            <li>Gdy 2 treningi z rzędu nic nie dają, apka przechodzi do następnej progresji ze ścieżki, np. z dokładania ciężaru na budowanie powtórzeń. Jeśli brakowało powtórzeń, najpierw zdejmuje ok. 5%.</li>
            <li><b>Siła:</b> gdy 3×5 stanie, apka daje większy ciężar po 3/3/3. Tym samym ciężarem dochodzisz do 5/5/5, a potem znowu jest ciężej.</li>
            <li>Wszystko zależy od tego, ile procent ciężaru to najmniejszy skok. Do 4,5% najpierw po prostu dokładasz ciężar. Gdy skok jest większy, od razu idziesz od 3 powtórzeń w górę, a przy bardzo dużym do 6 albo więcej.</li>
            <li>W hipertrofii i iso apka dokłada serie. Gdy dadzą więcej kg, wraca do powtórzeń albo sekund. Zmienisz to przy kroku ścieżki: Plan → Metody treningowe → Progresja.</li>
            <li>Apka sama ustala, ile zapasu zostawić: w sile i iso 1–2, w hipertrofii 0–1. „Ledwo” w sile znaczy: powtórz ten ciężar. „Zapas 3+” znaczy: za lekko, więc skok będzie większy, a gdy nie da się tyle dołożyć, od razu o 2–3 powtórzenia więcej.</li>
            <li>Gdy brakuje dużo powtórzeń, apka sama zmniejszy ciężar. W seriach MAX „Ledwo” niczego nie wstrzymuje, bo robisz je do końca.</li>
            <li>Nowy ciężar i powtórzenia są już wpisane w treningu, a pod nimi widać, co się zmieniło od ostatniego razu i dlaczego. Gdy coś nie pasuje, popraw − i +.</li>
            <li>Ścieżki zmienisz w <Go to="metody/progresje">Metodach treningowych</Go>, w części Progresja. Inną dla jednego ćwiczenia wybierzesz też w Bazie.</li>
            <li>Po bólu ciężar nie rośnie.</li>
            <li>Stałą zasadę zamiast automatycznej ustawisz w planie, w części Progresja. Co będzie następnym razem, widać też w <Go to="historia">Historii</Go>.</li>
          </ul>
        </Part>
        <Part title="Rośnie, sprawdzamy, stoi" note="ocena ćwiczeń w Sile">
          <ul>
            <li><b>▲ rośnie:</b> najlepszy wynik był w jednym z 2 ostatnich treningów.</li>
            <li><b>● sprawdzamy:</b> od najlepszego minęły 2 treningi. Jeszcze nic nie zmieniaj.</li>
            <li><b>■ stoi:</b> 3 treningi bez poprawy albo 2 z rzędu słabsze, a ścieżka progresji już się skończyła. Pora coś wybrać.</li>
            <li>Więcej kilogramów to zawsze postęp. Przy tym samym ciężarze liczą się powtórzenia.</li>
            <li>Liczą się treningi obecnego planu, bez tych z bólem. Pierwsza ocena jest po 3.</li>
          </ul>
        </Part>
        <Part title="Podpowiedzi" note="kiedy coś radzę i co wtedy">
          <ul>
            <li><b>Ćwiczenie stoi:</b> dopiero gdy skończy się ścieżka progresji. Do wyboru: jeszcze 2 treningi, inne powtórzenia albo inne ćwiczenie. Zmieniaj jedną rzecz naraz, wtedy wiadomo, co pomogło.</li>
            <li><b>Opuszczone treningi:</b> plan czeka na sesji, na której stoi, niczego nie trzeba nadrabiać. Po 2 tygodniach bez ćwiczenia apka powtarza ostatni ciężar, po 3 daje ok. 5% mniej, po 6 ok. 10% mniej.</li>
            <li><b>Możliwe za duże zmęczenie:</b> większość ćwiczeń naraz stoi albo słabnie. Rada to lżejszy tydzień: w tych ćwiczeniach ten sam ciężar i połowa serii, a to, co rośnie, normalnie. Potem idziesz dalej od ostatniego pełnego treningu, bo lżejszy dzień nie liczy się jako słabszy. Dopóki wyniki rosną, apka tego nie proponuje, nawet gdy idzie ledwo.</li>
            <li><b>Pora zmienić plan:</b> najbardziej odstaje coś, czego plan nie rozwija. Dopóki plan działa, pojawia się dopiero pod jego koniec.</li>
            <li><b>Długość planu:</b> skrócić, gdy nie działa, albo wydłużyć, gdy dalej rośniesz.</li>
            <li>Plan zmienia się dopiero, gdy to zatwierdzisz. Powody i to, co wybrano, są w <Go to="postep/podpowiedzi">Podpowiedziach</Go>.</li>
          </ul>
        </Part>
        <Part title="Słowa i skróty" note="3×5–8, Iso10, Ch10, MAX">
          <ul>
            <li><b>3×5:</b> 3 serie po 5 powtórzeń. <b>3×5–8:</b> zaczynasz od 5, a ciężar rośnie po dojściu do 8.</li>
            <li><b>Iso10:</b> trzymasz ciężar 10 s. <b>Ch10:</b> 10 s na maksa przeciw oporowi nie do ruszenia.</li>
            <li><b>MAX:</b> tyle powtórzeń, ile się da.</li>
            <li><b>P i L:</b> prawa i lewa ręka.</li>
            <li><b>Siła:</b> ciężko i mało powtórzeń. <b>Hipertrofia:</b> więcej powtórzeń, blisko upadku. <b>Rehab:</b> lekko i bez bólu. Bez wyboru apka bierze hipertrofię od 8 powtórzeń. Na utrzymanie po prostu daj czemuś mniej serii.</li>
            <li><b>★:</b> najważniejsze ćwiczenia w sesji.</li>
          </ul>
        </Part>
        <Part title="Dane i telefon" note="kopia, raport, wysyłanie planu">
          <ul>
            <li>Na iPhonie w Safari: Udostępnij → Do ekranu początkowego. ArmMaker otwiera się wtedy jak zwykła aplikacja.</li>
            <li>Telefon i komputer mają te same dane, gdy zalogujesz się na to samo konto.</li>
            <li>W <Go to="ustawienia">Ustawieniach</Go> pobierzesz kopię zapasową wszystkiego i raport: plan, treningi, podpowiedzi i następne sesje, np. do pokazania trenerowi.</li>
            <li>„Wyślij plan” daje link z samym planem. Twoich kilogramów i wyników w nim nie ma.</li>
          </ul>
        </Part>
      </div>
    </main>
  );
}

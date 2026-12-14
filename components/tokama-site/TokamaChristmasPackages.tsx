import Image from "next/image";
import Link from "next/link";
import { TokamaSignup } from "./TokamaSignup";
import styles from "./TokamaChristmasPackages.module.css";

export function TokamaChristmasPackages({ locale }: { locale: "pl" | "en" }) {
  const pl = locale === "pl";
  return (
    <main className={styles.page}>
      <section className={styles.hero} aria-labelledby="christmas-heading">
        <div className={styles.copy}>
          <Link href={pl ? "/" : "/en"} className={styles.back}>
            ← {pl ? "Strona główna" : "Home"}
          </Link>
          <p className={styles.eyebrow}>CHRISTMAS AT TOKAMA</p>
          <h1 id="christmas-heading">{pl ? <>Pakiety <em>świąteczne.</em></> : <>Christmas <em>packages.</em></>}</h1>
          <p>{pl ? "Długie poranki, czas przy wspólnym stole i święta we własnym rytmie. Przygotowujemy świąteczne pobyty w TOKAMA." : "Slow mornings, time around the table and Christmas at your own pace. We’re preparing festive stays at TOKAMA."}</p>
          <a href="#powiadomienie" className={styles.action}>
            {pl ? "Powiadom mnie o starcie" : "Notify me at launch"} <span aria-hidden="true">↓</span>
          </a>
        </div>
        <div className={styles.photo}>
          <Image src="/christmas/tokama-zima.jpg" alt={pl ? "Domek TOKAMA zimą" : "A TOKAMA cottage in winter"} fill sizes="(max-width: 760px) 100vw, 50vw" preload />
        </div>
      </section>
      <section id="powiadomienie" className={styles.signup} aria-labelledby="christmas-signup">
        <div>
          <p className={styles.eyebrow}>{pl ? "JUŻ WKRÓTCE" : "COMING SOON"}</p>
          <h2 id="christmas-signup">{pl ? "Dowiedz się o starcie sprzedaży." : "Hear when bookings open."}</h2>
          <p>{pl ? "Zostaw adres e-mail, a damy Ci znać, gdy pakiety będą dostępne." : "Leave your email and we’ll let you know when the packages are available."}</p>
        </div>
        <TokamaSignup purpose="christmas_launch" locale={locale} />
      </section>
    </main>
  );
}

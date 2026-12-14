import { FaFacebookF, FaInstagram } from "react-icons/fa";
import styles from "./TokamaSocialLinks.module.css";

export function TokamaSocialLinks() {
  return <div className={styles.links}>
    <a href="https://www.instagram.com/tokama_windyki/" target="_blank" rel="noopener noreferrer" aria-label="Instagram TOKAMA" title="Instagram — @tokama_windyki"><FaInstagram aria-hidden="true" /></a>
    <a href="https://www.facebook.com/tokama.domki/" target="_blank" rel="noopener noreferrer" aria-label="Facebook TOKAMA" title="Facebook — TOKAMA"><FaFacebookF aria-hidden="true" /></a>
  </div>;
}

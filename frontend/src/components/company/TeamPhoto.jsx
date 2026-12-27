import photo from "@/assets/photos/team-960.webp";

/** The welcome picture beside the first steps of a new company. It says nothing the page needs, so it has no words of its own. */
export default function TeamPhoto({ className = "" }) {
  return <img src={photo} alt="" width={960} height={784} decoding="async" className={`object-cover ${className}`} />;
}

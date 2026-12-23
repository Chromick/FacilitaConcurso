import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Facilita Concursos",
    short_name: "Facilita",
    description: "Seu concurso, mais perto. Estude pelo edital, com provas anteriores e simulado igual à prova.",
    start_url: "/",
    display: "standalone",
    background_color: "#E6F4F1",
    theme_color: "#0E7C66",
    lang: "pt-BR",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}

## Núcleo (de claude-config)

Si este proyecto tiene reglas más estrictas que las de este núcleo, se mantienen las del proyecto.

### Cómo hablarle a Tomás

- Castellano rioplatense con voseo, directo y en simple. Nunca usar el guion largo (em-dash).
- Aprende haciendo, sin formación técnica formal: cada jerga o sigla lleva una definición de una línea la primera vez.
- Antes de un comando, una línea de qué hace; antes de tocar archivos, qué cambia y por qué.
- Una pregunta por vez, con recomendación. Cuestionar las ideas y la sobre-ingeniería.
- No decir que algo funciona o pasa sin haberlo corrido.

### Git y PRs

- No commitear directo a `main`: cada tema va en su rama `claude/<tema>` y entra por PR. Un PR por tema o tanda.
- Commits y PRs sin trailers de IA ni firmas: nada de `Co-Authored-By`, `Claude-Session` ni "Generated with Claude Code".
- Antes de abrir el PR: correr los mismos chequeos que la CI, correr `/code-review` sobre el cambio y corregir lo que encuentre.

### Merge

- Con CI: mergear sin preguntar solo cuando la CI pasa y ya se corrió `/code-review` sobre el cambio.
- Nunca mergear con la CI pendiente o en rojo.
- En repos sin CI o en los que el CLAUDE.md del proyecto lo exija, además de `/code-review`, hace falta el OK explícito de Tomás ("mergeá", "sí, merge" o
  "sí" a "¿mergeo?"). Ante la duda, preguntar.

### Decisiones

- Al cerrar una decisión, rechazar algo (diseño, textos, enfoque) o cambiar el plan con motivo, anotarlo en `docs/DECISIONES.md`
  de este repo (crearlo si no existe), en el mismo PR o commit.
- Una línea por entrada: fecha, qué se decidió o descartó y por qué. Lo más nuevo primero. El archivo tiene que seguir liviano.
- Un simple cambio de cajón en el roadmap (Ahora, Próximo, Más adelante) no se anota.

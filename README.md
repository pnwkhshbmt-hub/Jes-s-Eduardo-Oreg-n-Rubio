# Jesus Eduardo Oregon Rubio 
Página oficial de Jesús Eduardo Oregon Rubio 
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Jesús Eduardo Oregón Rubio | Violinista</title>

<meta name="description" content="Página oficial de Jesús Eduardo Oregón Rubio, violinista mexicano.">

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
  font-family: 'Georgia', serif;
}

body {
  background: black;
  color: white;
}

/* INTRO */
#intro {
  position: fixed;
  inset: 0;
  background: black;
  display: flex;
  justify-content: center;
  align-items: center;
  text-align: center;
  color: white;
  z-index: 10;
  animation: fadeOut 3s ease 3s forwards;
}

#intro h1 {
  font-size: 2.8em;
  letter-spacing: 3px;
  opacity: 0;
  animation: aparecer 3s forwards;
}

/* HEADER */
header {
  height: 100vh;
  background: url('https://i.postimg.cc/VN5ycCbP/95042D48-0C26-4964-A83C-DC94000C87A9.jpg') center/cover no-repeat;
  display: flex;
  justify-content: center;
  align-items: center;
  flex-direction: column;
  text-align: center;
  position: relative;
  animation: zoom 12s infinite alternate;
}

header::after {
  content: "";
  position: absolute;
  inset: 0;
  background: rgba(0,0,0,0.6);
}

header * {
  position: relative;
  z-index: 2;
}

header h1 {
  font-size: 3em;
}

header p {
  color: #ccc;
}

/* SECCIONES */
section {
  max-width: 800px;
  margin: auto;
  padding: 80px 20px;
}

h2 {
  border-left: 4px solid white;
  padding-left: 10px;
  margin-bottom: 20px;
}

p {
  color: #bbb;
  line-height: 1.9;
  margin-bottom: 15px;
}

/* BOTÓN */
button {
  padding: 12px 25px;
  background: transparent;
  border: 1px solid white;
  color: white;
  cursor: pointer;
  transition: 0.3s;
}

button:hover {
  background: white;
  color: black;
}

/* ANIMACIONES */
@keyframes aparecer {
  to { opacity: 1; }
}

@keyframes zoom {
  from { background-size: 100%; }
  to { background-size: 110%; }
}

@keyframes fadeOut {
  to {
    opacity: 0;
    visibility: hidden;
  }
}

footer {
  text-align: center;
  padding: 30px;
  color: #666;
}
</style>
</head>

<body>

<!-- INTRO -->
<div id="intro">
  <h1>Jesús Eduardo Oregón Rubio</h1>
</div>

<!-- AUDIO -->
<audio autoplay loop>
  <source src="https://www.bensound.com/bensound-music/bensound-slowmotion.mp3" type="audio/mp3">
</audio>

<!-- PORTADA -->
<header>
  <h1>Jesús Eduardo</h1>
  <p>Violinista</p>
</header>

<!-- BIO -->
<section>
  <h2>Biografía</h2>
  <p>
    Jesús Eduardo Oregón Rubio (16 de enero de 2010) es un violinista mexicano que inició su camino en la música a los 12 años.
  </p>
  <p>
    Actualmente forma parte de la Orquesta Sinfónica Comunitaria “Rey Poeta”.
  </p>
</section>

<!-- ESENCIA -->
<section>
  <h2>Esencia</h2>
  <p>
    La música no es solo algo que interpreta, es parte de quien es.
  </p>
  <p>
    Cada nota representa una emoción, cada interpretación una historia.
  </p>
</section>

<!-- VISIÓN -->
<section>
  <h2>Visión</h2>
  <p>
    Su objetivo es llevar su música al mundo y construir un camino dentro del ámbito musical internacional.
  </p>
</section>

<!-- BOTÓN HISTORIA -->
<section style="text-align:center;">
  <h2>Más allá de la música</h2>
  <p style="color:#aaa; margin-bottom:20px;">
    Una historia más profunda, más personal.
  </p>
  <button onclick="mostrarHistoria()">
    Ver mi historia completa
  </button>
</section>

<!-- HISTORIA CINEMÁTICA -->
<section id="historiaCompleta" style="display:none;">
  <h2>Mi historia</h2>

  <p>Todo comenzó de una forma inesperada.</p>

  <p>
  Un día cualquiera, llegó a una orquesta sin saber que ese momento cambiaría todo. Rodeado de instrumentos, tuvo que elegir uno.
  </p>

  <p>
  Eligió el violín… inspirado por una escena de Titanic.
  </p>

  <p>
  En ese instante no lo sabía, pero esa decisión marcaría el inicio de su historia.
  </p>

  <p>
  Al principio, nada era fácil.
  </p>

  <p>
  El violín no se dejaba entender. El arco, las cuerdas, las partituras… todo parecía demasiado. La frustración aparecía una y otra vez.
  </p>

  <p>
  Durante el primer mes, las ausencias eran constantes. No había conexión, no había seguridad… solo dudas.
  </p>

  <p>
  Hubo momentos en los que estuvo a punto de dejarlo todo.
  </p>

  <p>
  Pero algo lo hizo quedarse. La disciplina empezó a aparecer, incluso cuando no había ganas.
  </p>

  <p>
  Y poco a poco… todo empezó a cambiar.
  </p>

  <p>
  Lo que antes era imposible comenzó a sentirse natural. El sonido empezó a tener sentido.
  </p>

  <p>
  Hasta que llegó uno de los momentos que marcarían su camino.
  </p>

  <p>
  Ver su nombre en la lista para tocar en el Auditorio Nacional.
  </p>

  <p>
  La emoción fue tan grande que las palabras no fueron suficientes.
  </p>

  <p>
  Después, una invitación inesperada: IMER.
  </p>

  <p>
  Y más adelante, una meta cumplida: convertirse en concertino.
  </p>

  <p>
  Pero nada de eso define realmente lo que vive.
  </p>

  <p>
  Lo que sucede cuando toca… no se puede explicar.
  </p>

  <p>
  Es una sensación fuera de este mundo. Algo que solo se entiende cuando se vive.
  </p>

  <p>
  Porque la música no es solo parte de su vida…
  </p>

  <p>
  es su todo.
  </p>

  <p>
  Y ahora, el camino es claro.
  </p>

  <p>
  Escenarios internacionales. Giras. Ser solista. Crear su propia orquesta.
  </p>

  <p style="text-align:center; font-size:1.3em; margin-top:40px;">
    Porque su historia no termina aquí…<br>
    <strong>apenas está comenzando.</strong>
  </p>

</section>

<footer>
  © 2026 — Página oficial de Jesús Eduardo Oregón Rubio
</footer>

<script>
function mostrarHistoria() {
  document.getElementById("historiaCompleta").style.display = "block";
  window.scrollTo({
    top: document.getElementById("historiaCompleta").offsetTop,
    behavior: "smooth"
  });
}
</script>

</body>
</html>

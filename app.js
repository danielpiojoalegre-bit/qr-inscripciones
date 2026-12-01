const ARCHIVO_DATOS = "data/inscripciones.json";

function normalizarNumero(valor) {
  return String(valor ?? "").trim().toUpperCase();
}

const CAMPOS_FICHA = ["nombre", "documento", "curso", "fecha", "estado"];

function urlDeLaFicha(inscripcion) {
  const numero = typeof inscripcion === "string" ? inscripcion : inscripcion.numero;
  const carpeta = location.pathname.replace(/[^/]*$/, "");
  const url = new URL("inscripcion.html", location.origin + carpeta);
  url.searchParams.set("n", numero);
  if (inscripcion && typeof inscripcion === "object" && inscripcion.propia) {
    url.searchParams.set("propia", "1");
    for (const campo of CAMPOS_FICHA) {
      if (inscripcion[campo]) url.searchParams.set(campo, inscripcion[campo]);
    }
  }
  return url.toString();
}

function claseDeEstado(estado) {
  const texto = String(estado ?? "").toLowerCase();
  if (texto.includes("confirm")) return "confirmada";
  if (texto.includes("pend")) return "pendiente";
  if (texto.includes("espera")) return "espera";
  return "otra";
}

function formatearFecha(iso) {
  if (!iso) return "Sin fecha";
  const fecha = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(fecha.getTime())) return String(iso);
  return new Intl.DateTimeFormat("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(fecha);
}

function elemento(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto != null) nodo.textContent = texto;
  return nodo;
}

function filaDato(termino, valor) {
  const grupo = document.createElement("div");
  grupo.append(elemento("dt", null, termino), elemento("dd", null, valor || "—"));
  return grupo;
}

const CLAVE_PROPIAS = "inscripciones-propias";

function leerPropias() {
  try {
    const datos = JSON.parse(localStorage.getItem(CLAVE_PROPIAS) || "[]");
    return Array.isArray(datos) ? datos : [];
  } catch {
    return [];
  }
}

function guardarPropia(inscripcion) {
  try {
    const clave = normalizarNumero(inscripcion.numero);
    const propias = leerPropias().filter((item) => normalizarNumero(item.numero) !== clave);
    propias.push({ ...inscripcion, propia: true });
    localStorage.setItem(CLAVE_PROPIAS, JSON.stringify(propias));
  } catch {
    // La ficha queda en el enlace aunque el navegador no permita memoria local.
  }
}

async function cargarInscripciones() {
  const respuesta = await fetch(ARCHIVO_DATOS);
  if (!respuesta.ok) {
    throw new Error("No se pudieron cargar las inscripciones.");
  }
  const datos = await respuesta.json();
  if (!Array.isArray(datos)) {
    throw new Error("El archivo de inscripciones no tiene el formato esperado.");
  }
  const mapa = new Map();
  for (const item of datos) mapa.set(normalizarNumero(item.numero), item);
  for (const item of leerPropias()) mapa.set(normalizarNumero(item.numero), item);
  return [...mapa.values()];
}

function buscarInscripcion(lista, numero) {
  const clave = normalizarNumero(numero);
  if (!clave) return null;
  return lista.find((item) => normalizarNumero(item.numero) === clave) || null;
}

function mostrarMensaje(contenedor, texto, esError) {
  contenedor.replaceChildren();
  const mensaje = elemento("p", esError ? "mensaje mensaje-error" : "mensaje", texto);
  const acciones = elemento("div", "acciones");
  const volver = elemento("a", "boton", "Buscar otro número");
  volver.href = "index.html";
  acciones.append(volver);
  contenedor.append(mensaje, acciones);
}

function dibujarFicha(contenedor, inscripcion) {
  const ficha = elemento("article", "ficha");
  ficha.append(
    elemento("p", "numero", inscripcion.numero),
    elemento("h1", null, inscripcion.nombre || "Sin nombre"),
    elemento(
      "p",
      `estado estado-${claseDeEstado(inscripcion.estado)}`,
      inscripcion.estado || "Sin estado"
    )
  );
  const datos = elemento("dl", "datos");
  datos.append(
    filaDato("Documento", inscripcion.documento),
    filaDato("Curso", inscripcion.curso),
    filaDato("Fecha", formatearFecha(inscripcion.fecha)),
    filaDato("Estado", inscripcion.estado)
  );
  const acciones = elemento("div", "acciones");
  const volver = elemento("a", null, "Buscar otro número");
  volver.href = "index.html";
  acciones.append(volver);
  if (inscripcion.propia) {
    ficha.append(datos, elemento("p", "aviso", "Inscripción guardada. El QR de esta ficha abre estos datos."), acciones);
  } else {
    ficha.append(datos, acciones);
  }
  contenedor.replaceChildren(ficha);
  document.title = `${inscripcion.nombre || inscripcion.numero} · Inscripción`;
}

function inscripcionDesdeConsulta() {
  const params = new URLSearchParams(location.search);
  const numero = normalizarNumero(params.get("n") || params.get("numero"));
  if (!numero) return null;
  const inscripcion = { numero, propia: params.get("propia") === "1" };
  for (const campo of CAMPOS_FICHA) inscripcion[campo] = (params.get(campo) || "").trim();
  const traeDatos = inscripcion.propia || CAMPOS_FICHA.some((campo) => inscripcion[campo]);
  return traeDatos ? inscripcion : null;
}

async function iniciarFicha() {
  const contenedor = document.querySelector("#ficha");
  const params = new URLSearchParams(location.search);
  const numero = params.get("n") || params.get("numero");
  const consulta = inscripcionDesdeConsulta();
  if (!normalizarNumero(numero)) {
    mostrarMensaje(contenedor, "Falta el número de inscripción.", true);
    return;
  }
  if (consulta) {
    guardarPropia(consulta);
    dibujarFicha(contenedor, consulta);
    return;
  }

  try {
    const lista = await cargarInscripciones();
    const inscripcion = buscarInscripcion(lista, numero);
    if (!inscripcion) {
      mostrarMensaje(
        contenedor,
        `No hay una inscripción con el número ${String(numero).trim()}.`,
        true
      );
      return;
    }
    dibujarFicha(contenedor, inscripcion);
  } catch (error) {
    mostrarMensaje(contenedor, error.message, true);
  }
}

function avisoDeOrigen() {
  const aviso = document.querySelector("#aviso-origen");
  if (!aviso) return;
  if (location.protocol === "file:") {
    aviso.hidden = false;
    aviso.textContent =
      "Abrí esta hoja desde el sitio publicado. Un QR generado desde el archivo local no se puede leer en el celular.";
    return;
  }
  if (location.hostname === "localhost" || location.hostname === "127.0.0.1") {
    aviso.hidden = false;
    aviso.textContent =
      "Estás en la computadora local. Los QR van a apuntar a esta dirección y el celular no va a poder abrirlos desde otra red.";
  }
}

async function dibujarTarjeta(inscripcion) {
  const tarjeta = elemento("article", "tarjeta");
  const destino = urlDeLaFicha(inscripcion);
  tarjeta.dataset.url = destino;
  tarjeta.append(
    elemento("p", "numero", inscripcion.numero),
    elemento("h2", null, inscripcion.nombre || "Sin nombre")
  );

  if (typeof QRCode === "undefined") {
    throw new Error("No se pudo cargar el generador de QR.");
  }
  const soporte = document.createElement("div");
  new QRCode(soporte, {
    text: destino,
    width: 512,
    height: 512,
    colorDark: "#1c2430",
    colorLight: "#ffffff",
    correctLevel: QRCode.CorrectLevel.M,
  });
  const lienzo = soporte.querySelector("canvas");
  const generado = soporte.querySelector("img");
  const imagen = elemento("img");
  imagen.alt = `QR de la inscripción ${inscripcion.numero}`;
  imagen.width = 168;
  imagen.height = 168;
  if (lienzo) {
    imagen.src = lienzo.toDataURL("image/png");
  } else if (generado) {
    imagen.src = generado.src;
  } else {
    throw new Error("No se pudo crear el QR.");
  }
  tarjeta.append(imagen, elemento("p", "curso", inscripcion.curso || ""));

  const enlace = elemento("a", "enlace-qr", destino);
  enlace.href = destino;
  tarjeta.append(enlace);
  return tarjeta;
}

async function iniciarImpresion() {
  const hoja = document.querySelector("#hoja");
  const boton = document.querySelector("#boton-imprimir");
  avisoDeOrigen();
  if (boton) {
    boton.disabled = true;
    boton.addEventListener("click", () => window.print());
  }

  try {
    const lista = await cargarInscripciones();
    if (lista.length === 0) {
      hoja.replaceChildren(elemento("p", "mensaje", "No hay inscripciones para imprimir."));
      return;
    }
    const tarjetas = await Promise.all(lista.map(dibujarTarjeta));
    hoja.replaceChildren(...tarjetas);
    if (boton) boton.disabled = false;
  } catch (error) {
    hoja.replaceChildren(elemento("p", "mensaje mensaje-error", error.message));
  }
}

function valorFormulario(datos, campo) {
  return String(datos.get(campo) || "").trim();
}

function iniciarCarga() {
  const formulario = document.querySelector("#form-cargar");
  formulario?.addEventListener("submit", (evento) => {
    evento.preventDefault();
    const datos = new FormData(formulario);
    const inscripcion = {
      numero: normalizarNumero(datos.get("n") || datos.get("numero")),
      nombre: valorFormulario(datos, "nombre"),
      documento: valorFormulario(datos, "documento"),
      curso: valorFormulario(datos, "curso"),
      fecha: valorFormulario(datos, "fecha"),
      estado: valorFormulario(datos, "estado"),
      propia: true,
    };
    if (!inscripcion.numero) return;
    guardarPropia(inscripcion);
    location.href = urlDeLaFicha(inscripcion);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const pagina = document.body.dataset.page;
  if (pagina === "ficha") iniciarFicha();
  if (pagina === "imprimir") iniciarImpresion();
  if (pagina === "cargar") iniciarCarga();
});
// Datos de demostración: se usan cuando la API no está disponible (fallback).
// Cada libro refleja la estructura esperada del backend (id, titulo, autor, genero, estado, calificacion).
const MOCK_LIBROS = [
  { id: 1, titulo: 'Cien años de soledad', autor: 'Gabriel García Márquez', genero: 'Realismo mágico', estado: 'Leído', calificacion: 5 },
  { id: 2, titulo: 'El principito', autor: 'Antoine de Saint-Exupéry', genero: 'Fábula', estado: 'Leyendo', calificacion: 4 },
  { id: 3, titulo: '1984', autor: 'George Orwell', genero: 'Distopía', estado: 'Pendiente', calificacion: 0 },
  { id: 4, titulo: 'Rayuela', autor: 'Julio Cortázar', genero: 'Realismo mágico', estado: 'Leído', calificacion: 5 },
  { id: 5, titulo: 'El hobbit', autor: 'J. R. R. Tolkien', genero: 'Fantasía', estado: 'Leyendo', calificacion: 4 },
  { id: 6, titulo: 'Ensayo sobre la ceguera', autor: 'José Saramago', genero: 'Ficción', estado: 'Pendiente', calificacion: 0 }
];

// Valores posibles para el estado de lectura de un libro
const ESTADOS = ['Pendiente', 'Leyendo', 'Leído'];

// Rutas de las demás vistas. Los formularios/detalle aún no existen: solo se accede a ellas.
const URL_CREAR = 'crear-libro.html';
const URL_DETALLE = 'detalle-libro.html';

// Estado global de la vista: libros en memoria, filtros activos y libro pendiente de eliminar
const state = {
  libros: [],
  filtros: { busqueda: '', genero: '', estado: '' },
  libroAEliminar: null
};

// Referencias cacheadas a los elementos del DOM (se llenan en cacheDOM)
const els = {};

// Obtiene y guarda una vez las referencias a los elementos del DOM que la app necesita manipular
function cacheDOM() {
  els.tablaBody = document.getElementById('tbody-libros');
  els.inputBusqueda = document.getElementById('input-busqueda');
  els.selectGenero = document.getElementById('select-genero');
  els.selectEstado = document.getElementById('select-estado');
  els.btnAgregar = document.getElementById('btn-agregar');
  els.modalEliminar = document.getElementById('modal-eliminar');
  els.btnCancelar = document.getElementById('btn-cancelar');
  els.btnConfirmar = document.getElementById('btn-confirmar');
  els.toastContainer = document.getElementById('toast-container');
  els.loadingOverlay = document.getElementById('loading-overlay');
}

// Conecta los eventos de los controles: filtros (con debounce en la búsqueda),
// botón "Agregar" y acciones de la tabla (delegación de eventos) y del modal.
function bindEvents() {
  els.inputBusqueda.addEventListener('input', debounce((e) => {
    state.filtros.busqueda = e.target.value.trim().toLowerCase();
    renderTabla();
  }, 250));

  els.selectGenero.addEventListener('change', (e) => {
    state.filtros.genero = e.target.value;
    renderTabla();
  });

  els.selectEstado.addEventListener('change', (e) => {
    state.filtros.estado = e.target.value;
    renderTabla();
  });

  els.btnAgregar.addEventListener('click', () => {
    window.location.href = URL_CREAR;
  });

  els.tablaBody.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-accion]');
    if (!btn) return;
    const id = Number(btn.dataset.id);
    const accion = btn.dataset.accion;

    if (accion === 'ver') {
      window.location.href = `${URL_DETALLE}?id=${id}`;
    } else if (accion === 'editar') {
      window.location.href = `${URL_CREAR}?id=${id}`;
    } else if (accion === 'eliminar') {
      abrirModalEliminar(id);
    }
  });

  els.btnCancelar.addEventListener('click', cerrarModalEliminar);
  els.btnConfirmar.addEventListener('click', confirmarEliminar);
  els.modalEliminar.addEventListener('click', (e) => {
    if (e.target === els.modalEliminar) cerrarModalEliminar();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.modalEliminar.hidden) cerrarModalEliminar();
  });
}

// Rellena el selector de género con los valores únicos presentes en los libros cargados
function poblarFiltroGeneros() {
  const generos = [...new Set(state.libros.map((l) => l.genero))].sort();
  generos.forEach((genero) => {
    const opt = document.createElement('option');
    opt.value = genero;
    opt.textContent = genero;
    els.selectGenero.appendChild(opt);
  });
}

// Aplica los tres filtros activos (texto, género, estado) sobre la lista de libros
function librosFiltrados() {
  const { busqueda, genero, estado } = state.filtros;
  return state.libros.filter((libro) => {
    const coincideBusqueda =
      !busqueda ||
      libro.titulo.toLowerCase().includes(busqueda) ||
      libro.autor.toLowerCase().includes(busqueda);
    const coincideGenero = !genero || libro.genero === genero;
    const coincideEstado = !estado || libro.estado === estado;
    return coincideBusqueda && coincideGenero && coincideEstado;
  });
}

// Devuelve la etiqueta visual (badge) de colores según el estado de lectura
function badgeEstado(estado) {
  const clases = {
    'Pendiente': 'badge-pendiente',
    'Leyendo': 'badge-leyendo',
    'Leído': 'badge-leido'
  };
  const clase = clases[estado] || 'badge-pendiente';
  return `<span class="badge ${clase}">${esc(estado)}</span>`;
}

// Renderiza la calificación con estrella; muestra un guion cuando aún no hay calificación
function renderCalificacion(calificacion) {
  if (!calificacion) {
    return '<span class="calificacion calificacion-vacia">—</span>';
  }
  return `<span class="calificacion"><span class="material-icons" aria-hidden="true">star</span> ${calificacion}</span>`;
}

// Pinta el tbody con los libros filtrados; si no hay resultados muestra un mensaje de vacío.
// Las filas incluyen botones de acción con data-accion/data-id para la delegación de eventos.
function renderTabla() {
  const libros = librosFiltrados();

  if (libros.length === 0) {
    els.tablaBody.innerHTML = `
      <tr>
        <td colspan="6" class="table-empty">
          <span class="material-icons" aria-hidden="true">menu_book</span>
          No hay libros para mostrar.
        </td>
      </tr>`;
    return;
  }

  els.tablaBody.innerHTML = libros.map((libro) => `
    <tr>
      <td>${esc(libro.titulo)}</td>
      <td>${esc(libro.autor)}</td>
      <td>${esc(libro.genero)}</td>
      <td>${badgeEstado(libro.estado)}</td>
      <td>${renderCalificacion(libro.calificacion)}</td>
      <td class="col-acciones">
        <div class="row-acciones">
          <button class="icon-btn icon-btn-ver" type="button" data-accion="ver" data-id="${libro.id}" title="Ver" aria-label="Ver libro ${esc(libro.titulo)}">
            <span class="material-icons" aria-hidden="true">visibility</span>
          </button>
          <button class="icon-btn icon-btn-editar" type="button" data-accion="editar" data-id="${libro.id}" title="Editar" aria-label="Editar libro ${esc(libro.titulo)}">
            <span class="material-icons" aria-hidden="true">edit</span>
          </button>
          <button class="icon-btn icon-btn-eliminar" type="button" data-accion="eliminar" data-id="${libro.id}" title="Eliminar" aria-label="Eliminar libro ${esc(libro.titulo)}">
            <span class="material-icons" aria-hidden="true">delete</span>
          </button>
        </div>
      </td>
    </tr>`).join('');
}

// Escapa texto para insertarlo seguro en HTML (previene inyección de código)
function esc(texto) {
  const div = document.createElement('div');
  div.textContent = texto == null ? '' : String(texto);
  return div.innerHTML;
}

/*  Modal de eliminación  */

// Muestra el modal y guarda el libro seleccionado a la espera de confirmación
function abrirModalEliminar(id) {
  const libro = state.libros.find((l) => l.id === id);
  if (!libro) return;
  state.libroAEliminar = libro;
  els.modalEliminar.hidden = false;
  els.btnCancelar.focus();
}

// Oculta el modal y descarta el libro pendiente de eliminación
function cerrarModalEliminar() {
  els.modalEliminar.hidden = true;
  state.libroAEliminar = null;
}

// Envía la petición DELETE a la API; al confirmar elimina el libro del estado local,
// refresca la tabla y notifica el resultado. Ante error muestra un toast de fallo.
function confirmarEliminar() {
  const libro = state.libroAEliminar;
  if (!libro) return;

  setLoading(true);

  fetch(`/api/libros/${libro.id}`, { method: 'DELETE' })
    .then((res) => {
      if (!res.ok) throw new Error('Error al eliminar el libro');
      return res.json();
    })
    .then(() => {
      state.libros = state.libros.filter((l) => l.id !== libro.id);
      cerrarModalEliminar();
      renderTabla();
      mostrarToast(`"${libro.titulo}" eliminado correctamente`, 'success');
    })
    .catch(() => {
      mostrarToast('No se pudo eliminar el libro. Inténtalo de nuevo.', 'error');
    })
    .finally(() => setLoading(false));
}

/*  Carga de datos: fetch con fallback a mock  */

// Intenta obtener los libros desde /api/libros; si la API falla o responde mal,
// usa los datos mock locales. Al terminar puebla los filtros y renderiza la tabla.
function cargarLibros() {
  setLoading(true);

  return fetch('/api/libros', { headers: { 'Accept': 'application/json' } })
    .then((res) => {
      if (!res.ok) throw new Error('Respuesta del servidor no válida');
      return res.json();
    })
    .then((data) => {
      state.libros = Array.isArray(data) ? data : [];
      return { origen: 'api', libros: state.libros };
    })
    .catch(() => {
      state.libros = MOCK_LIBROS.map((l) => ({ ...l }));
      return { origen: 'mock', libros: state.libros };
    })
    .finally(() => {
      poblarFiltroGeneros();
      renderTabla();
      setLoading(false);
    });
}

/*  Utilidades  */

// Retrasa la ejecución de una función hasta que pase un intervalo sin nuevas llamadas
// (se usa en la búsqueda para evitar renderizar en cada tecla)
function debounce(fn, ms) {
  let timer = null;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), ms);
  };
}

// Crea una notificación temporal (toast) con icono según el tipo (success, error, info)
// y la elimina automáticamente tras unos segundos
function mostrarToast(mensaje, tipo = 'info') {
  const iconos = {
    success: 'check_circle',
    error: 'error',
    info: 'info'
  };

  const toast = document.createElement('div');
  toast.className = `toast toast-${tipo}`;
  toast.setAttribute('role', 'status');
  toast.innerHTML = `
    <span class="material-icons" aria-hidden="true">${iconos[tipo] || 'info'}</span>
    <span>${esc(mensaje)}</span>
  `;

  els.toastContainer.appendChild(toast);

  const quitar = () => {
    toast.classList.add('toast-ocultando');
    setTimeout(() => toast.remove(), 200);
  };

  setTimeout(quitar, 3200);
}

// Muestra u oculta el overlay de carga (spinner) según el estado de la petición
function setLoading(activo) {
  els.loadingOverlay.hidden = !activo;
}

// Punto de entrada: cachea el DOM, conecta los eventos y dispara la carga inicial
function init() {
  cacheDOM();
  bindEvents();
  cargarLibros();
}

document.addEventListener('DOMContentLoaded', init);

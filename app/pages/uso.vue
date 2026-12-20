<script setup lang="ts">
useStaticPage({
  title: "Uso de los datos — ComparaDólar",
  description:
    "Condiciones de uso de los datos públicos de ComparaDólar: cotizaciones, estadísticas del sitio, cita de la fuente y alcance.",
});
</script>

<template>
  <div class="max-w-3xl mx-auto space-y-8 px-4 py-8">
    <UButton to="/" icon="i-heroicons-arrow-left" variant="ghost" color="neutral">
      Volver
    </UButton>

    <article class="prose prose-zinc dark:prose-invert max-w-none space-y-4">
      <h1 class="text-4xl font-bold">Uso de los datos</h1>
      <p>
        Esta página indica cómo se pueden usar los datos públicos de
        <strong>comparadolar.ar</strong>: las cotizaciones de la API y las
        estadísticas de
        <a href="/datos-abiertos">Datos abiertos</a>.
      </p>

      <h2>Qué cubre</h2>
      <p>
        Cubre las cotizaciones de compra y venta publicadas por la API y los
        archivos JSON de visitas y clics salientes del sitio. Las estadísticas
        son agregadas: no incluyen datos personales ni el detalle de una sesión.
      </p>

      <h2>Uso permitido</h2>
      <p>
        Se pueden consultar, descargar y reutilizar esos datos. Eso incluye
        conservar una copia local y publicar un trabajo basado en ellos, siempre
        que el uso no presente las cifras como una cotización oficial de un
        banco, una casa de cambio o un organismo público.
      </p>

      <h2>Cita</h2>
      <p>Una publicación que use estos datos tiene que citar el sitio:</p>
      <blockquote>
        ComparaDólar
        <a href="https://comparadolar.ar">https://comparadolar.ar</a>
      </blockquote>

      <h2>Actualización</h2>
      <p>
        Las cotizaciones cambian durante el día. Las estadísticas abiertas se
        regeneran una vez por día y el último día puede figurar incompleto. Las
        condiciones de esta página pueden actualizarse; vale la versión
        publicada en esta URL.
      </p>

      <h2>Contacto</h2>
      <p>
        Consultas:
        <a href="mailto:hi@enzonotario.me">hi@enzonotario.me</a>
        o
        <a href="/contact">/contact</a>.
      </p>
    </article>
  </div>
</template>

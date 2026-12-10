# CLASIFICACION_HERIDOS_ACCIDENTE
En función de los datos de un accidente determina la probabilidad de que existan heridos, para programar el envío de la ambulancia.

## Ver en línea

- **Inicio:** https://german-velez.github.io/CLASIFICACION_HERIDOS_ACCIDENTE/
- **Simulador:** https://german-velez.github.io/CLASIFICACION_HERIDOS_ACCIDENTE/simulador_hay_heridos.html
- **Asistente de consultas:** https://german-velez.github.io/CLASIFICACION_HERIDOS_ACCIDENTE/simulador_hay_heridos.html#asistente
- **EDA y elección de la variable objetivo:** https://german-velez.github.io/CLASIFICACION_HERIDOS_ACCIDENTE/analisis_variables_objetivo.html
- **Comparación de modelos (ML tradicional sin año):** https://german-velez.github.io/CLASIFICACION_HERIDOS_ACCIDENTE/pagina_heridos_ML_tradicional_sin_anio.html
- **Infografía (PDF):** https://german-velez.github.io/CLASIFICACION_HERIDOS_ACCIDENTE/Infografia_hay_heridos_pliego.pdf

## Descargas

- [Dataset de accidentes (CSV)](https://german-velez.github.io/CLASIFICACION_HERIDOS_ACCIDENTE/accidentes_historico.csv)
- [Cuaderno del pipeline (Jupyter)](https://german-velez.github.io/CLASIFICACION_HERIDOS_ACCIDENTE/Clasificacion_hay_heridos_pipeline.ipynb)

## Contenido

| Archivo | Qué es |
|---|---|
| `index.html` | Página de inicio con enlaces |
| `simulador_hay_heridos.html` | Simulador interactivo con el Random Forest (80 árboles) embebido |
| `agente.js` | Asistente de consultas en español, integrado al simulador |
| `analisis_variables_objetivo.html` | EDA del dataset inicial, comparación de 9 variables objetivo y matriz de confusión con umbral |
| `pagina_heridos_ML_tradicional_sin_anio.html` | Página de comparación de modelos de ML tradicional sin la variable año |
| `Infografia_hay_heridos_pliego.html` / `.pdf` | Infografía del proyecto |
| `Clasificacion_hay_heridos_pipeline.ipynb` | Notebook del pipeline del modelo |
| `Clasificacion_heridos_ML_tradicional_sin_anio.ipynb` | Comparación de modelos sin la variable año |
| `accidentes_historico.csv` | Datos de accidentes |

## Asistente de consultas

El botón **"Pregúntele al asistente"** del simulador responde preguntas en español:

- Estima la probabilidad de heridos para un caso: *"Palmas k12+300 a las 3 a. m. el sábado"*, y sigue la conversación: *"¿y a las 6 p. m.?"*, *"¿y en el k30?"*.
- Busca la hora con más y menos riesgo en un punto: *"peor hora en Medellín - El Santuario k25"*.
- Compara vías, kilómetros y horas con el histórico.
- Explica el modelo: métricas, umbral, variables y por qué se excluye el tipo de accidente.

Funciona por completo en el navegador, con el mismo modelo del simulador: no usa servidores ni claves de API y no envía datos a ningún lado. Es un asistente basado en reglas, no un modelo de lenguaje.

> El modelo tiene un ROC-AUC de 0,64: sirve como apoyo para priorizar, no para decidir solo.

# Auto Financing Optimizer

Calculador de financiación automotor. Herramienta para concesionarias Chevrolet que arma todas las combinaciones de crédito posibles para una unidad 0km, combinando GPAT, Banco Nación (BNA +Autos) y Banco Provincia (Préstamos a distancia).

## Qué hace

- Elegís la versión y el precio se completa solo (se puede modificar)
- Cargás el efectivo y el usado que entrega el cliente
- Calcula los gastos de la unidad una sola vez (patente e impuesto provincial 3%, aranceles, flete y formularios, GP02)
- Calcula los gastos de GPAT solo cuando se usa GPAT (quebranto con IVA, sellado de prenda, confección de prenda)
- Respeta los topes de cada plan, el mínimo de BNA y la cuota máxima de Provincia
- Ordena las combinaciones por cuota más baja, menor entrega en efectivo o mejor financiación
- Muestra el detalle completo de cada combinación

## Cómo usarlo

Abrir `web/index.html` en el navegador. No necesita servidor ni conexión a internet.

## Estructura

```
web/          calculador (HTML, CSS y JavaScript en un solo archivo)
extension/    extensión de Chrome para leer BNA y Provincia (en desarrollo)
docs/         planificación por sprints
```

## Fórmulas

- Cuota GPAT = capital / 1000 × coeficiente del plan
- Gastos GPAT = capital × quebranto × 1,21
- Sellado de prenda = 1,2% × plazo × cuota
- Cuota BNA = sistema francés + IVA sobre intereses
- Cuota Provincia = sistema francés

## Autor

Mariano Murinigo

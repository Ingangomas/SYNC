-- Carga del % Avance real que ya estaba marcado a mano en el Excel
-- (CRONOGRAMA_CATALINA_6.xlsx, columna F) al momento de construir la app.
-- El seed 0002 dejo progreso=0 en todas las partidas porque se genero a partir
-- de las fechas calculadas, no del avance que el usuario fue marcando despues
-- en el Excel. Esta migracion corrige eso una sola vez, partida por partida,
-- usando el id real de cada tarea (no por nombre, porque varios nombres se
-- repiten en distintas zonas/grupos: p.ej. "Movilizacion, Limpieza & Bote de
-- Escombros" aparece en Preliminares, Marquesina, 1er Nivel, Sotano y Deck).
--
-- Estado se recalcula solo (es una columna calculada en v_tasks), y el rollup
-- de Zona/Grupo tambien se recalcula solo (MIN/MAX/AVG sobre estas partidas).

update tasks set progreso = 100 where id = '97541252-8157-5f0f-9276-5b43b7ee25ee'; -- Item 1: Verja Frontal Provisional Pino y Zinc Acanalado
update tasks set progreso = 20  where id = '40eed7af-b30e-5d22-b38a-f6c006157726'; -- Item 2: Alquiler de Bano Portatil
update tasks set progreso = 20  where id = 'd2c06733-101d-52e1-972f-f8676060447a'; -- Item 3: Personal Por La Casa
update tasks set progreso = 20  where id = 'df75bac0-8760-53c3-8f9b-cbbb24880b82'; -- Item 4: Guarda Almacen
update tasks set progreso = 100 where id = '1bc323b3-d972-5f50-b0d2-7b4ee4da64c6'; -- Item 5: Equipos de Proteccion de Personal & Seguridad
update tasks set progreso = 10  where id = 'fff17810-ee49-55fb-8300-4087c64107f8'; -- Item 8: Demolicion de Piso de Coralina & Hormigon en Acceso Vehicular
update tasks set progreso = 100 where id = '1d917abf-e728-5812-adeb-ac41a54dbddd'; -- Item 10: Desmantelamiento Pergola Existente
update tasks set progreso = 65  where id = 'ce3ab24f-3fb6-5ce9-9625-df9ceda8e9af'; -- Item 12: Movilizacion, Limpieza & Bote de Escombros (Marquesina)
update tasks set progreso = 100 where id = '37260185-cee9-553a-9557-a5ccfb5cb9e4'; -- Item 52: Demolicion de Piso Existente 1er Nivel
update tasks set progreso = 100 where id = '319fb4d5-bfae-5545-8b33-0dda42b652f0'; -- Item 53: Desmonte de Closet, Muebles de Bano, Puertas, Cristales
update tasks set progreso = 100 where id = 'db742a67-66cf-50b2-ab60-74c07f2e58bb'; -- Item 55: Desmonte de Aparatos Sanitarios en Hab. Master
update tasks set progreso = 100 where id = '657537b0-f75a-5344-aacf-7ad5a615dc9c'; -- Item 56: Apertura de Hueco de Puerta en Bano Master
update tasks set progreso = 100 where id = '43076aaf-015b-5b7e-bb9b-ca16bc2932b3'; -- Item 57: Movilizacion, Limpieza & Bote de Escombros (1er Nivel)
update tasks set progreso = 100 where id = '7d2b59c7-ed4a-5dbb-8c0f-2c45716b924c'; -- Item 76: Demolicion de Piso Existente Sotano
update tasks set progreso = 100 where id = 'f760b440-e5c8-5298-8fca-efdf0a18d2d9'; -- Item 77: Desmonte de Closet, Muebles de Bano (Sotano)
update tasks set progreso = 100 where id = '478f58ac-feeb-51ff-bc2f-cf2c8491fd39'; -- Item 78: Desmonte de Piezas en Escaleras Existentes
update tasks set progreso = 100 where id = '33cf70cc-fa97-57b4-98ba-8beccc4587eb'; -- Item 79: Demolicion de Pisos de Hormigon & Escalera en Family
update tasks set progreso = 100 where id = '5c3c3ece-6758-5082-9c42-87dd4a6133a5'; -- Item 80: Movilizacion, Limpieza & Bote de Escombros (Sotano)
update tasks set progreso = 100 where id = '7020d0f8-f0c6-5223-8f46-e105967aecbf'; -- Item 81: Excavacion Zapata de Muros en Family
update tasks set progreso = 50  where id = '65864c93-710c-53cb-89c6-5081c456cbbc'; -- Item 87: Blocks BNP
update tasks set progreso = 50  where id = '65201c81-0771-5ea0-ab4e-281f89ec3934'; -- Item 88: Blocks SNP
update tasks set progreso = 100 where id = '6331b4e2-d28b-5d99-840c-51e3d5bb83a2'; -- Item 89: Cierre de Hueco en Habitacion Existente
update tasks set progreso = 100 where id = '08be4d6f-0d3e-5725-8d94-23c8c418c9bc'; -- Item 110: Replanteo (Piscina)
update tasks set progreso = 5   where id = '956d05e2-3d6b-5aee-928d-96b562636292'; -- Item 111: Demolicion de Muros en Piscina Existente
update tasks set progreso = 100 where id = 'c5a7920b-50b8-547b-b0a6-fc04b5bb4e40'; -- Item 125: Demolicion de Piso en Deck Existente
update tasks set progreso = 100 where id = '6055f93f-4dd1-58ff-acd4-49839f736d73'; -- Item 126: Demolicion de Huellas & Contrahuellas de Coralina
update tasks set progreso = 100 where id = 'b0b3d023-65fb-5850-9680-c6b03fa6af35'; -- Item 127: Desmantelamiento Revestimiento en Jacuzzi & Espejos de Agua
update tasks set progreso = 100 where id = '1b1d9cd1-4334-5b9b-9c27-eb48d2ad0b7a'; -- Item 128: Movilizacion, Limpieza & Bote de Escombros (Deck)

-- Las 162 partidas restantes se quedan en progreso=0 porque en el Excel
-- tambien estaban en 0% al momento de leerlo (nadie ha marcado avance ahi).

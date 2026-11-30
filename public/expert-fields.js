export const expertGroups = [
  {
    title: 'Модель и система',
    selects: [
      ['brand', 'Производитель'],
      ['os', 'Операционная система', [['android', 'Android'], ['ios', 'iOS'], ['harmonyos', 'HarmonyOS']]],
    ],
    numbers: [['yearMin', 'Год выпуска от', 'year', 'min', 1, 1900, 2100]]
  },
  {
    title: 'Экран',
    selects: [['panel', 'Тип экрана', [['oled', 'OLED / AMOLED'], ['lcd', 'LCD / IPS / TFT']]]],
    numbers: [
      ['inchesMin', 'Диагональ от, ″', 'inches', 'min', 0.01, 1, 15],
      ['inchesMax', 'Диагональ до, ″', 'inches', 'max', 0.01, 1, 15],
      ['refreshMin', 'Частота от, Гц', 'refresh', 'min'],
      ['brightnessMin', 'Яркость от, нит', 'brightness', 'min'],
      ['ppiMin', 'Плотность от, ppi', 'ppi', 'min'],
      ['pwmMin', 'ШИМ от, Гц', 'pwm', 'min']
    ],
    checks: [['ltpo', 'LTPO'], ['pwm', 'ШИМ выше 1920 Гц']]
  },
  {
    title: 'Процессор и память',
    numbers: [
      ['ramMin', 'ОЗУ от, ГБ', 'ram', 'min'],
      ['storageMin', 'Накопитель от, ГБ', 'storage', 'min'],
      ['processMax', 'Техпроцесс до, нм', 'process', 'max', 0.1],
      ['coresMin', 'Ядра ЦП от', 'cpuCores', 'min']
    ],
    checks: [['ufs', 'UFS 4.0'], ['process', 'Техпроцесс до 4 нм'], ['microSD', 'Слот microSD']]
  },
  {
    title: 'Камеры и видео',
    numbers: [
      ['cameraMin', 'Основная от, Мп', 'cameraMp', 'min'],
      ['selfieMin', 'Фронтальная от, Мп', 'selfieMp', 'min'],
      ['lensMin', 'Тыльных камер от', 'rearCameraCount', 'min'],
      ['zoomMin', 'Оптический зум от, ×', 'zoom', 'min', 0.1],
      ['apertureMax', 'Диафрагма до, f/', 'aperture', 'max', 0.01]
    ],
    checks: [['ois', 'Оптическая стабилизация (OIS)'], ['telephoto', 'Телеобъектив'],
      ['sensor', 'Сенсор от 1/1,56″'], ['ultrawide', 'Сверхширокоугольная камера'], ['video4k', 'Видео 4K или 8K']]
  },
  {
    title: 'Аккумулятор и зарядка',
    numbers: [['batteryMin', 'Ёмкость от, мАч', 'battery', 'min'], ['chargeMin', 'Проводная от, Вт', 'charge', 'min'],
      ['wirelessMin', 'Беспроводная от, Вт', 'wireless', 'min']],
    checks: [['wireless', 'Беспроводная зарядка']]
  },
  {
    title: 'Связь и разъёмы',
    checks: [['network5g', '5G'], ['nfc', 'NFC'], ['esim', 'eSIM'], ['dualSim', 'Две SIM'],
      ['wifi6', 'Wi-Fi 6 или новее'], ['usbC', 'USB-C'], ['headphoneJack', 'Разъём 3,5 мм'], ['infrared', 'ИК-порт']]
  },
  {
    title: 'Корпус и защита',
    selects: [['ip', 'Степень защиты', [['ip67', 'IP67'], ['ip68', 'IP68'], ['ip69', 'IP69 / IP69K']]]],
    numbers: [['weightMax', 'Вес до, г', 'weight', 'max'], ['widthMax', 'Ширина до, мм', 'width', 'max', 0.1],
      ['depthMax', 'Толщина до, мм', 'depth', 'max', 0.1]],
    checks: [['ip68', 'Защита IP68'], ['fingerprint', 'Сканер отпечатка']]
  }
];

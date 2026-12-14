import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const script = await readFile(new URL('../script.js', import.meta.url), 'utf8');
const styles = await readFile(
  new URL('../styles.css', import.meta.url),
  'utf8',
);
const categories = [
  ...html.matchAll(
    /<section\s+class="menu-category"\s+id="([^"]+)"[\s\S]*?<\/section>/g,
  ),
];

test('every menu item has exactly one positive integer order number', () => {
  assert.ok(categories.length > 0, 'Menu categories must be present');
  for (const [section, id] of categories) {
    const rows = [
      ...section.matchAll(/<tr>\s*<th scope="row">[\s\S]*?<\/tr>/g),
    ];
    assert.ok(rows.length > 0, `${id} must contain menu items`);
    for (const [row] of rows) {
      const name = row.match(/class="item-name">([^<]+)/)?.[1];
      const numbers = [...row.matchAll(/class="item-number">([^<]*)<\/span>/g)];
      assert.equal(
        numbers.length,
        1,
        `${id}: ${name} must have exactly one number`,
      );
      assert.match(
        numbers[0][1],
        /^[1-9]\d*$/,
        `${id}: ${name} must have a positive integer number`,
      );
    }
  }
});

test('every category numbers items consecutively from one in display order', () => {
  for (const [section, id] of categories) {
    const numbers = [
      ...section.matchAll(/class="item-number">(\d+)<\/span>/g),
    ].map((match) => Number(match[1]));
    assert.deepEqual(
      numbers,
      Array.from({ length: numbers.length }, (_, index) => index + 1),
      id,
    );
  }
});

test('every pizza subcategory and menu category lists items from lowest to highest price', () => {
  for (const [section, id] of categories) {
    const tables = [
      ...section.matchAll(/<table class="menu-table">[\s\S]*?<\/table>/g),
    ];
    for (const [table] of tables) {
      const rows = [
        ...table.matchAll(/<tr>\s*<th scope="row">[\s\S]*?<\/tr>/g),
      ];
      const prices = rows.map(([row]) => {
        const price = row.match(/<td>(\d+)&nbsp;kr<\/td>/);
        assert.ok(price, `${id}: each item must have a price in kronor`);
        return Number(price[1]);
      });
      if (id === 'pizza' && table.includes('Klassiska pizzor')) {
        const names = rows.map(
          ([row]) => row.match(/class="item-name">([^<]+)/)?.[1],
        );
        assert.deepEqual(names.slice(-3), ['Jamaica', 'Diamore', 'Godfather']);
        assert.deepEqual(
          prices.slice(0, -3),
          [...prices.slice(0, -3)].sort((a, b) => a - b),
          id,
        );
      } else if (id === 'hamburgare') {
        assert.deepEqual(prices, [110, 125, 150, 120, 130, 150, 135, 155]);
      } else if (id === 'drycker') {
        assert.deepEqual(prices, [15, 25, 45, 25]);
      } else if (id === 'kebabmeny') {
        assert.deepEqual(
          prices,
          [145, 145, 155, 155, 130, 130, 130, 130, 130, 130, 130, 130],
        );
      } else {
        assert.deepEqual(
          prices,
          [...prices].sort((a, b) => a - b),
          id,
        );
      }
    }
  }
});

test('drinks contain only the three generic drink options', () => {
  const drinks = categories.find(([, id]) => id === 'drycker');
  assert.ok(drinks, 'The drinks category must be present');
  const rows = [
    ...drinks[0].matchAll(/<tr>\s*<th scope="row">[\s\S]*?<\/tr>/g),
  ].map(([row]) => row);
  assert.equal(rows.length, 4);
  assert.deepEqual(
    rows.map((row) => row.match(/class="item-name">([^<]+)/)?.[1]),
    ['Burk', 'Flaska', 'Flaska 1,5L', 'Energidryck'],
  );
  assert.deepEqual(
    rows.map((row) => Number(row.match(/<td>(\d+)&nbsp;kr<\/td>/)?.[1])),
    [15, 25, 45, 25],
  );
  assert.match(html, /href="#drycker">Drycker<span>4<\/span>/);
  assert.match(drinks[0], /class="category-count">4 drycker<\/span>/);
  assert.doesNotMatch(drinks[0], /Coca-Cola|Fanta|Festis/);
});

test('pizza categories and kebab menu use the requested names and prices', () => {
  const kebab = categories.find(([, id]) => id === 'kebabmeny');
  assert.doesNotMatch(html, /id="kycklingmeny"|Kycklingmeny/);
  assert.match(kebab[0], /class="category-count">12 rätter<\/span>/);
  assert.doesNotMatch(html, /Livaspecial/);
  assert.match(html, /<h4 class="menu-subheading">Klassiska pizzor<\/h4>/);
  assert.match(
    html,
    /class="item-name">Vagabondo<\/span>[\s\S]*?<td>145&nbsp;kr<\/td>/,
  );
  for (const [name, price] of [
    ['Gyrospizza', 145],
    ['Jamaica', 145],
    ['Diamore', 145],
    ['Godfather', 145],
  ]) {
    const classic = html.match(
      new RegExp(
        `<h4 class="menu-subheading">Klassiska pizzor<\\/h4>[\\s\\S]*?class="item-name">${name}<\\/span>[\\s\\S]*?<td>${price}&nbsp;kr<\\/td>`,
      ),
    );
    assert.ok(classic, `${name} must be in Klassiska pizzor at ${price} kr`);
  }
  for (const [name, price] of [
    ['Kebabpizza', 145],
    ['Linus Special', 145],
    ['Kebabpizza Special', 155],
    ['Kebabpizza Kungen', 155],
  ]) {
    const kebabItem = kebab[0].match(
      new RegExp(
        `class="item-name">${name}<\/span>[\\s\\S]*?<td>${price}&nbsp;kr<\/td>`,
      ),
    );
    assert.ok(
      kebabItem,
      `${name} must be at the top of Kebabmeny at ${price} kr`,
    );
  }
  assert.ok(html.includes('id="barnmeny"'));
  assert.ok(html.includes('<h3 id="barnmeny-title">Barnmeny</h3>'));
});

test('pizza descriptions include the base ingredients exactly once', () => {
  const pizza = categories.find(([, id]) => id === 'pizza');
  assert.ok(pizza, 'The pizza category must be present');
  const descriptions = [
    ...pizza[0].matchAll(/class="item-description"\s*>([\s\S]*?)<\/span\s*>/g),
  ].map(([, description]) => description.replace(/\s+/g, ' ').trim());

  assert.ok(descriptions.length > 0);
  for (const description of descriptions) {
    assert.match(description, /^Tomatsås, ost(?:,|$)/);
    assert.equal((description.match(/Tomatsås, ost/g) ?? []).length, 1);
  }
});

test('all Favoritpizzor cost 145 kr', () => {
  const favorites = html.match(
    /<h4 class="menu-subheading">Favoritpizzor<\/h4>[\s\S]*?<\/table>/,
  );
  assert.ok(favorites, 'Favoritpizzor must be present');
  const prices = [...favorites[0].matchAll(/<td>(\d+)&nbsp;kr<\/td>/g)].map(
    ([, price]) => Number(price),
  );
  assert.equal(prices.length, 12);
  assert.deepEqual(prices, Array(12).fill(145));
});

test('Bagarens special and Oxfilépizzor use the requested prices', () => {
  const expectedPrices = new Map([
    ['Viking', 150],
    ['Quattro Formaggi', 150],
    ['Häreborg Special', 150],
    ['Gudmundstjärn', 150],
  ]);
  for (const [name, price] of expectedPrices) {
    assert.match(
      html,
      new RegExp(`class="item-name">${name}<\/span>[\\s\\S]*?<td>${price}&nbsp;kr<\/td>`),
    );
  }
  assert.match(
    html,
    /class="item-name">Viking<\/span>[\s\S]*?Tomatsås, ost, Ölkorv, salami, bacon, fefferoni,\s*pepperoni korv, tomater/,
  );
  const oxfilé = html.match(
    /<h4 class="menu-subheading">Oxfilépizzor<\/h4>[\s\S]*?<\/table>/,
  );
  assert.ok(oxfilé, 'Oxfilépizzor must be present');
  assert.match(
    oxfilé[0],
    /class="item-name">Ambulans<\/span>[\s\S]*?<td>155&nbsp;kr<\/td>/,
  );
  const bagarens = html.match(
    /<h4 class="menu-subheading">Bagarens special<\/h4>[\s\S]*?<\/table>/,
  );
  assert.ok(bagarens, 'Bagarens special must be present');
  assert.doesNotMatch(bagarens[0], /Ambulans/);
});

test('burger menu uses the requested item order and prices', () => {
  const burgers = categories.find(([, id]) => id === 'hamburgare');
  assert.ok(burgers, 'The burger menu category must be present');
  const items = [
    ...burgers[0].matchAll(
      /class="item-name">([^<]+)<\/span>[\s\S]*?<td>(\d+)&nbsp;kr<\/td>/g,
    ),
  ].map(([, name, price]) => [name, Number(price)]);

  assert.deepEqual(items, [
    ['Hamburgare 90 g', 110],
    ['Hamburgare 150 g', 125],
    ['Hamburgare 180 g', 150],
    ['Spicy Kycklingburgare 120 g', 120],
    ['Blacklist-burgare 90 g', 130],
    ['Blacklist-burgare 150 g', 150],
    ['Järde burgare 90 g', 135],
    ['Järde burgare 150 g', 155],
  ]);
});

test('kebab rolls and plates include their requested salad ingredients', () => {
  const kebab = categories.find(([, id]) => id === 'kebabmeny');
  assert.ok(kebab, 'The kebab menu category must be present');

  const rows = [
    ...kebab[0].matchAll(
      /class="item-name">([^<]+)<\/span>[\s\S]*?class="item-description"[^>]*>([\s\S]*?)<\/span/g,
    ),
  ].map(([, name, description]) => [
    name,
    description.replace(/\s+/g, ' ').trim(),
  ]);
  const descriptions = new Map(rows);

  assert.match(descriptions.get('Kebabrulle'), /isbergssallad, tomat, rödlök, vitlökssås/);
  assert.match(descriptions.get('Kebabtallrik'), /isbergssallad, tomat, gurka, rödlök, vitlökssås/);
  for (const name of ['Kycklingrulle', 'Falafelrulle']) {
    assert.match(descriptions.get(name), /isbergssallad, tomat, rödlök, dressing/);
  }
  for (const name of ['Kycklingtallrik', 'Falafeltallrik']) {
    assert.match(descriptions.get(name), /isbergssallad, tomat, gurka, rödlök, dressing/);
  }
  assert.equal(
    descriptions.get('Gyrosrulle'),
    'Gyros, tunnbröd, isbergssallad, tomat, rödlök, dressing',
  );
  assert.equal(
    descriptions.get('Gyrostallrik'),
    'Pommes, gyros, isbergssallad, tomat, gurka, rödlök, dressing',
  );
  assert.match(kebab[0], /class="category-count">12 rätter<\/span>/);
});

test('all salad descriptions include the base salad ingredients', () => {
  const salads = categories.find(([, id]) => id === 'sallader');
  assert.ok(salads, 'The salad category must be present');
  const descriptions = [
    ...salads[0].matchAll(/class="item-description"\s*>([\s\S]*?)<\/span\s*>/g),
  ].map(([, description]) => description.replace(/\s+/g, ' ').trim());

  assert.equal(descriptions.length, 11);
  for (const description of descriptions) {
    assert.match(description, /^[Ii]sbergssallad, tomat, gurka(?:,|$)/);
  }
});

test('hero includes the pizzeria founding year', () => {
  assert.match(
    html,
    /<section class="hero"[\s\S]*?Grundat av Hawry 1998[\s\S]*?<\/section>/,
  );
});

test('grill and pasta items include salad ingredients except pasta dishes', () => {
  const grillPasta = categories.find(([, id]) => id === 'grill-pasta');
  assert.ok(grillPasta, 'The Grill & pasta category must be present');
  const rows = [
    ...grillPasta[0].matchAll(
      /class="item-name">([^<]+)<\/span>[\s\S]*?(?:class="item-description"[^>]*>([\s\S]*?)<\/span|<\/div>)/g,
    ),
  ].map(([, name, description = '']) => [
    name,
    description.replace(/\s+/g, ' ').trim(),
  ]);
  const descriptions = new Map(rows);

  for (const name of [
    'Grillbiff',
    'Lövbiff',
    'Schnitzel',
    'Fläskfilé',
    'Kycklingfilé',
  ]) {
    assert.match(
      descriptions.get(name),
      /^[Ii]sbergssallad, tomat, gurka, rödlök/,
    );
  }
  for (const name of ['Lasagne', 'Pasta Genovese', 'Husets pasta']) {
    assert.doesNotMatch(descriptions.get(name), /isbergssallad|rödlök/);
  }
});

test('latest menu details use the requested ingredients, prices, and opening hours', () => {
  const kebab = categories.find(([, id]) => id === 'kebabmeny');
  const kebabRows = new Map(
    [...kebab[0].matchAll(/class="item-name">([^<]+)<\/span>[\s\S]*?class="item-description"[^>]*>([\s\S]*?)<\/span/g)]
      .map(([, name, description]) => [name, description.replace(/\s+/g, ' ').trim()]),
  );

  assert.equal(
    kebabRows.get('Kebabpizza Kungen'),
    'Tomatsås, ost, kebabkött, isbergssallad, rödlök, tomat, fefferoni',
  );
  for (const name of ['Kebabpizza', 'Linus Special', 'Kebabpizza Special', 'Kebabpizza Kungen']) {
    assert.match(kebabRows.get(name), /fefferoni/);
  }
  for (const name of ['Kebabrulle', 'Kebabtallrik']) {
    assert.match(kebabRows.get(name), /vitlökssås/);
    assert.doesNotMatch(kebabRows.get(name), /dressing/);
  }

  const grillPasta = categories.find(([, id]) => id === 'grill-pasta');
  for (const name of ['Grillbiff', 'Lövbiff', 'Schnitzel']) {
    const row = grillPasta[0].match(new RegExp(`class="item-name">${name}<\/span>[\\s\\S]*?<td>135&nbsp;kr<\/td>`));
    assert.ok(row, `${name} must cost 135 kr`);
  }

  const salads = categories.find(([, id]) => id === 'sallader');
  const saladRows = new Map(
    [...salads[0].matchAll(/class="item-name">([^<]+)<\/span>[\s\S]*?class="item-description"[^>]*>([\s\S]*?)<\/span/g)]
      .map(([, name, description]) => [name, description.replace(/\s+/g, ' ').trim()]),
  );
  for (const [name, description] of saladRows) {
    if (name === 'Avocadosallad') assert.doesNotMatch(description, /inbakat bröd/);
    else assert.match(description, /inbakat bröd/);
    assert.match(description, /sås/);
  }

  const openingTimes = [...html.matchAll(/<time datetime="(\d{2}:\d{2})"/g)].map(([, time]) => time);
  assert.equal(openingTimes.length, 14);
  assert.deepEqual([...new Set(openingTimes)], ['11:00', '21:00']);
});

test('menu sections follow the category tab order without the extra menu tab', () => {
  const sectionOrder = [
    ...html.matchAll(/<section\s+class="menu-category"\s+id="([^"]+)"/g),
  ].map((match) => match[1]);
  assert.deepEqual(sectionOrder, [
    'pizza',
    'kebabmeny',
    'sallader',
    'grill-pasta',
    'hamburgare',
    'barnmeny',
    'drycker',
  ]);
  assert.doesNotMatch(html, /class="category-nav-title"/);
});

test('menu section headers receive category-appropriate decorative thumbnails', () => {
  for (const category of [
    'pizza',
    'chicken',
    'kebab',
    'salad',
    'pasta',
    'burger',
    'nuggets',
    'drink',
  ]) {
    assert.match(styles, new RegExp(`\\.category-thumbnail--${category} \\{`));
  }
  assert.match(script, /heading\.prepend\(image\)/);
  assert.doesNotMatch(script, /item\.prepend\(image\)/);
  assert.match(
    styles,
    /url\("assets\/menu-thumbnails\.jpg\?v=20261025-thumbnails"\)/,
  );
  assert.match(html, /href="styles\.css\?v=20261025-thumbnails"/);
  assert.match(html, /src="script\.js\?v=20261025-thumbnails"/);
});

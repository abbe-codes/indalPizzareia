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
        assert.deepEqual(names.slice(-4), [
          'Jamaica',
          'Livaspecial',
          'Diamore',
          'Godfather',
        ]);
        assert.deepEqual(
          prices.slice(0, -4),
          [...prices.slice(0, -4)].sort((a, b) => a - b),
          id,
        );
      } else if (id === 'hamburgare') {
        assert.deepEqual(prices, [110, 125, 150, 120, 130, 150, 135, 155]);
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
  assert.equal(rows.length, 3);
  assert.deepEqual(
    rows.map((row) => row.match(/class="item-name">([^<]+)/)?.[1]),
    ['Burk', 'Flaska', 'Energidryck'],
  );
  assert.deepEqual(
    rows.map((row) => Number(row.match(/<td>(\d+)&nbsp;kr<\/td>/)?.[1])),
    [15, 25, 25],
  );
  assert.match(html, /href="#drycker">Drycker<span>3<\/span>/);
  assert.match(drinks[0], /class="category-count">3 drycker<\/span>/);
  assert.doesNotMatch(drinks[0], /Coca-Cola|Fanta|Festis/);
});

test('pizza categories and chicken menu cleanup use the requested names and prices', () => {
  const chicken = categories.find(([, id]) => id === 'kycklingmeny');
  const kebab = categories.find(([, id]) => id === 'kebabmeny');
  assert.ok(chicken, 'The chicken menu category must be present');
  assert.equal(
    [...chicken[0].matchAll(/<tr>\s*<th scope="row">[\s\S]*?<\/tr>/g)].length,
    4,
  );
  assert.doesNotMatch(
    chicken[0],
    /Pasta Genovese|Kycklingnuggets|Friterad kyckling|Kycklingburgare|Blandsallad|Jamaica|Diamore|Godfather/,
  );
  assert.doesNotMatch(kebab[0], /Gyrospizza|Kebabpizza|Linos Special/);
  assert.match(html, /<h4 class="menu-subheading">Klassiska pizzor<\/h4>/);
  assert.match(
    html,
    /class="item-name">Vagabondo<\/span>[\s\S]*?<td>140&nbsp;kr<\/td>/,
  );
  for (const [name, price] of [
    ['Gyrospizza', 135],
    ['Kebabpizza', 140],
    ['Kebabpizza Special', 150],
    ['Kebabpizza Kungen', 150],
    ['Linos Special', 145],
    ['Jamaica', 140],
    ['Livaspecial', 145],
    ['Diamore', 140],
    ['Godfather', 140],
  ]) {
    const classic = html.match(
      new RegExp(
        `<h4 class="menu-subheading">Klassiska pizzor<\\/h4>[\\s\\S]*?class="item-name">${name}<\\/span>[\\s\\S]*?<td>${price}&nbsp;kr<\\/td>`,
      ),
    );
    assert.ok(classic, `${name} must be in Klassiska pizzor at ${price} kr`);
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
    ['Kycklingburgare 120 g', 120],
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

  for (const name of ['Kebabrulle', 'Kycklingrulle', 'Falafelrulle']) {
    assert.match(
      descriptions.get(name),
      /isbergssallad, tomat, rödlök, dressing/,
    );
  }
  for (const name of ['Kebabtallrik', 'Kycklingtallrik', 'Falafeltallrik']) {
    assert.match(
      descriptions.get(name),
      /isbergssallad, tomat, gurka, rödlök, dressing/,
    );
  }
  assert.equal(
    descriptions.get('Gyrosrulle'),
    'Gyros, tunnbröd, isbergssallad, tomat, rödlök, dressing',
  );
  assert.equal(
    descriptions.get('Gyrostallrik'),
    'Pommes, gyros, isbergssallad, tomat, gurka, rödlök, dressing',
  );
  assert.match(kebab[0], /class="category-count">8 rätter<\/span>/);
});

test('menu sections follow the category tab order without the extra menu tab', () => {
  const sectionOrder = [
    ...html.matchAll(/<section\s+class="menu-category"\s+id="([^"]+)"/g),
  ].map((match) => match[1]);
  assert.deepEqual(sectionOrder, [
    'pizza',
    'kycklingmeny',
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

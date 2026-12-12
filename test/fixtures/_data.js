// Deterministic fake data for the demo pages (no network).
window.DEMO = (() => {
  const first = ['Ada','Linus','Grace','Alan','Katherine','Tim','Margaret','Dennis','Barbara','Ken','Radia','Vint','Hedy','Edsger','Frances','Guido','Sophie','Yukihiro','Anita','Bjarne','Shafi','Donald','Fei-Fei','Jean','Ruchi','Satoshi','Mary','John','Evelyn','Niklaus'];
  const cities = ['Berlin','Pune','Nairobi','Lima','Toronto','Lagos','Hanoi','Lisbon','Bogotá','Dhaka'];
  const areas = ['Education','Health','Climate','Open data','Policy','Water','Livelihoods'];
  return Array.from({ length: 60 }, (_, i) => ({
    id: i + 1,
    name: `${first[i % first.length]} ${String.fromCharCode(65 + (i * 7) % 26)}.`,
    city: cities[(i * 3) % cities.length],
    area: areas[(i * 5) % areas.length],
    joined: `20${String(10 + (i % 15)).padStart(2,'0')}-0${1 + (i % 9)}-1${i % 10}`,
    donations: ((i * 37) % 500) + 20
  }));
})();
window.memberHTML = (m) => `<div class="avatar"></div><div><div class="name"><a href="detail.html?id=${m.id}">${m.name}</a></div><div class="city">${m.city} · joined <time datetime="${m.joined}">${m.joined}</time></div></div><span class="tag">${m.area}</span>`;

import type { LocalText } from '../types';

/**
 * Nusantara trivia for the dealer quiz (original questions, bilingual).
 * Each entry: question, the right answer, three wrong answers. Only well-established
 * facts are used (provincial capitals that have not moved recently, national symbols,
 * culture with a clear home region).
 */
export interface TriviaEntry { id: string; q: LocalText; a: string | LocalText; wrong: (string | LocalText)[] }

const T = (id: string, en: string): LocalText => ({ id, en });

export const TRIVIA: TriviaEntry[] = [
  // Provincial capitals
  { id: 'cap-aceh', q: T('Apa ibu kota Provinsi Aceh?', 'What is the capital of Aceh province?'), a: 'Banda Aceh', wrong: ['Medan', 'Lhokseumawe', 'Padang'] },
  { id: 'cap-sumut', q: T('Apa ibu kota Provinsi Sumatera Utara?', 'What is the capital of North Sumatra?'), a: 'Medan', wrong: ['Padang', 'Pekanbaru', 'Pematangsiantar'] },
  { id: 'cap-sumbar', q: T('Apa ibu kota Provinsi Sumatera Barat?', 'What is the capital of West Sumatra?'), a: 'Padang', wrong: ['Bukittinggi', 'Jambi', 'Bengkulu'] },
  { id: 'cap-riau', q: T('Apa ibu kota Provinsi Riau?', 'What is the capital of Riau province?'), a: 'Pekanbaru', wrong: ['Tanjungpinang', 'Batam', 'Dumai'] },
  { id: 'cap-kepri', q: T('Apa ibu kota Provinsi Kepulauan Riau?', 'What is the capital of the Riau Islands province?'), a: 'Tanjungpinang', wrong: ['Batam', 'Pekanbaru', 'Pangkalpinang'] },
  { id: 'cap-sumsel', q: T('Apa ibu kota Provinsi Sumatera Selatan?', 'What is the capital of South Sumatra?'), a: 'Palembang', wrong: ['Jambi', 'Lubuklinggau', 'Bandar Lampung'] },
  { id: 'cap-babel', q: T('Apa ibu kota Provinsi Kepulauan Bangka Belitung?', 'What is the capital of the Bangka Belitung Islands?'), a: 'Pangkalpinang', wrong: ['Tanjung Pandan', 'Tanjungpinang', 'Palembang'] },
  { id: 'cap-lampung', q: T('Apa ibu kota Provinsi Lampung?', 'What is the capital of Lampung province?'), a: 'Bandar Lampung', wrong: ['Metro', 'Palembang', 'Bengkulu'] },
  { id: 'cap-jabar', q: T('Apa ibu kota Provinsi Jawa Barat?', 'What is the capital of West Java?'), a: 'Bandung', wrong: ['Bogor', 'Bekasi', 'Cirebon'] },
  { id: 'cap-jateng', q: T('Apa ibu kota Provinsi Jawa Tengah?', 'What is the capital of Central Java?'), a: 'Semarang', wrong: ['Surakarta', 'Magelang', 'Yogyakarta'] },
  { id: 'cap-jatim', q: T('Apa ibu kota Provinsi Jawa Timur?', 'What is the capital of East Java?'), a: 'Surabaya', wrong: ['Malang', 'Kediri', 'Madiun'] },
  { id: 'cap-banten', q: T('Apa ibu kota Provinsi Banten?', 'What is the capital of Banten province?'), a: 'Serang', wrong: ['Tangerang', 'Cilegon', 'Pandeglang'] },
  { id: 'cap-bali', q: T('Apa ibu kota Provinsi Bali?', 'What is the capital of Bali province?'), a: 'Denpasar', wrong: ['Singaraja', 'Ubud', 'Gianyar'] },
  { id: 'cap-ntb', q: T('Apa ibu kota Provinsi Nusa Tenggara Barat?', 'What is the capital of West Nusa Tenggara?'), a: 'Mataram', wrong: ['Bima', 'Kupang', 'Sumbawa Besar'] },
  { id: 'cap-ntt', q: T('Apa ibu kota Provinsi Nusa Tenggara Timur?', 'What is the capital of East Nusa Tenggara?'), a: 'Kupang', wrong: ['Ende', 'Maumere', 'Mataram'] },
  { id: 'cap-kalbar', q: T('Apa ibu kota Provinsi Kalimantan Barat?', 'What is the capital of West Kalimantan?'), a: 'Pontianak', wrong: ['Singkawang', 'Palangka Raya', 'Samarinda'] },
  { id: 'cap-kalteng', q: T('Apa ibu kota Provinsi Kalimantan Tengah?', 'What is the capital of Central Kalimantan?'), a: 'Palangka Raya', wrong: ['Sampit', 'Pontianak', 'Balikpapan'] },
  { id: 'cap-kaltim', q: T('Apa ibu kota Provinsi Kalimantan Timur?', 'What is the capital of East Kalimantan?'), a: 'Samarinda', wrong: ['Balikpapan', 'Bontang', 'Tarakan'] },
  { id: 'cap-sulut', q: T('Apa ibu kota Provinsi Sulawesi Utara?', 'What is the capital of North Sulawesi?'), a: 'Manado', wrong: ['Bitung', 'Gorontalo', 'Tomohon'] },
  { id: 'cap-sulteng', q: T('Apa ibu kota Provinsi Sulawesi Tengah?', 'What is the capital of Central Sulawesi?'), a: 'Palu', wrong: ['Poso', 'Luwuk', 'Kendari'] },
  { id: 'cap-sulsel', q: T('Apa ibu kota Provinsi Sulawesi Selatan?', 'What is the capital of South Sulawesi?'), a: 'Makassar', wrong: ['Parepare', 'Palopo', 'Kendari'] },
  { id: 'cap-sultra', q: T('Apa ibu kota Provinsi Sulawesi Tenggara?', 'What is the capital of Southeast Sulawesi?'), a: 'Kendari', wrong: ['Baubau', 'Palu', 'Mamuju'] },
  { id: 'cap-maluku', q: T('Apa ibu kota Provinsi Maluku?', 'What is the capital of Maluku province?'), a: 'Ambon', wrong: ['Ternate', 'Tual', 'Jayapura'] },
  { id: 'cap-papua', q: T('Apa ibu kota Provinsi Papua?', 'What is the capital of Papua province?'), a: 'Jayapura', wrong: ['Merauke', 'Sorong', 'Ambon'] },

  // Traditional houses
  { id: 'house-gadang', q: T('Rumah Gadang adalah rumah adat dari provinsi mana?', 'Rumah Gadang is the traditional house of which province?'), a: T('Sumatera Barat', 'West Sumatra'), wrong: [T('Sumatera Utara', 'North Sumatra'), T('Riau', 'Riau'), T('Jambi', 'Jambi')] },
  { id: 'house-joglo', q: T('Joglo adalah rumah adat yang paling dikenal dari daerah mana?', 'Joglo is the best-known traditional house of which region?'), a: T('Jawa Tengah', 'Central Java'), wrong: [T('Bali', 'Bali'), T('Sumatera Barat', 'West Sumatra'), T('Papua', 'Papua')] },
  { id: 'house-tongkonan', q: T('Tongkonan adalah rumah adat suku apa?', 'Tongkonan is the traditional house of which people?'), a: 'Toraja', wrong: ['Bugis', 'Minahasa', 'Dayak'] },
  { id: 'house-honai', q: T('Honai adalah rumah adat dari daerah mana?', 'The Honai is a traditional house from which region?'), a: 'Papua', wrong: [T('Kalimantan', 'Kalimantan'), T('Nusa Tenggara Timur', 'East Nusa Tenggara'), T('Maluku', 'Maluku')] },
  { id: 'house-bolon', q: T('Rumah Bolon adalah rumah adat suku apa?', 'Rumah Bolon is the traditional house of which people?'), a: 'Batak', wrong: ['Minangkabau', 'Melayu', 'Betawi'] },

  // Dances & arts
  { id: 'dance-saman', q: T('Tari Saman berasal dari provinsi mana?', 'The Saman dance comes from which province?'), a: 'Aceh', wrong: [T('Sumatera Barat', 'West Sumatra'), T('Bali', 'Bali'), T('Jawa Barat', 'West Java')] },
  { id: 'dance-kecak', q: T('Tari Kecak berasal dari pulau mana?', 'The Kecak dance comes from which island?'), a: 'Bali', wrong: ['Lombok', 'Jawa', 'Sulawesi'] },
  { id: 'dance-piring', q: T('Tari Piring berasal dari provinsi mana?', 'The Piring (plate) dance comes from which province?'), a: T('Sumatera Barat', 'West Sumatra'), wrong: [T('Aceh', 'Aceh'), T('Jawa Tengah', 'Central Java'), T('Kalimantan Barat', 'West Kalimantan')] },
  { id: 'dance-jaipong', q: T('Tari Jaipong berasal dari provinsi mana?', 'Jaipong dance comes from which province?'), a: T('Jawa Barat', 'West Java'), wrong: [T('Jawa Timur', 'East Java'), T('Bali', 'Bali'), T('Banten', 'Banten')] },
  { id: 'art-reog', q: T('Reog berasal dari kota/kabupaten mana?', 'Reog comes from which regency?'), a: 'Ponorogo', wrong: ['Banyuwangi', 'Solo', 'Cirebon'] },
  { id: 'art-angklung', q: T('Angklung adalah alat musik tradisional dari provinsi mana?', 'The angklung is a traditional instrument from which province?'), a: T('Jawa Barat', 'West Java'), wrong: [T('Bali', 'Bali'), T('Sumatera Utara', 'North Sumatra'), T('Sulawesi Selatan', 'South Sulawesi')] },
  { id: 'art-sasando', q: T('Sasando adalah alat musik petik dari provinsi mana?', 'The sasando is a plucked instrument from which province?'), a: T('Nusa Tenggara Timur', 'East Nusa Tenggara'), wrong: [T('Papua', 'Papua'), T('Maluku', 'Maluku'), T('Bali', 'Bali')] },
  { id: 'art-ulos', q: T('Kain ulos adalah kain tradisional suku apa?', 'Ulos cloth is the traditional textile of which people?'), a: 'Batak', wrong: ['Dayak', 'Sasak', 'Toraja'] },
  { id: 'art-batik', q: T('Pada tahun berapa UNESCO mengakui batik Indonesia sebagai Warisan Budaya Takbenda?', 'In which year did UNESCO inscribe Indonesian batik as Intangible Cultural Heritage?'), a: '2009', wrong: ['1999', '2005', '2015'] },
  { id: 'art-noken', q: T('Noken adalah tas rajutan tradisional dari daerah mana?', 'Noken is a traditional knotted bag from which region?'), a: 'Papua', wrong: [T('Kalimantan', 'Kalimantan'), T('Sulawesi', 'Sulawesi'), T('Sumatera', 'Sumatra')] },

  // Food
  { id: 'food-rendang', q: T('Rendang adalah masakan khas daerah mana?', 'Rendang is a signature dish of which region?'), a: T('Sumatera Barat (Minangkabau)', 'West Sumatra (Minangkabau)'), wrong: [T('Jawa Timur', 'East Java'), T('Sulawesi Utara', 'North Sulawesi'), T('Bali', 'Bali')] },
  { id: 'food-gudeg', q: T('Gudeg adalah makanan khas kota mana?', 'Gudeg is a signature dish of which city?'), a: 'Yogyakarta', wrong: ['Bandung', 'Medan', 'Makassar'] },
  { id: 'food-pempek', q: T('Pempek adalah makanan khas kota mana?', 'Pempek is a signature dish of which city?'), a: 'Palembang', wrong: ['Padang', 'Pontianak', 'Semarang'] },
  { id: 'food-papeda', q: T('Papeda, bubur sagu, adalah makanan khas daerah mana?', 'Papeda, a sago porridge, is typical of which region?'), a: T('Papua dan Maluku', 'Papua and Maluku'), wrong: [T('Jawa Barat', 'West Java'), T('Aceh', 'Aceh'), T('Bali', 'Bali')] },
  { id: 'food-rawon', q: T('Rawon, sup daging berkuah hitam, adalah masakan khas daerah mana?', 'Rawon, a black beef soup, is typical of which region?'), a: T('Jawa Timur', 'East Java'), wrong: [T('Sumatera Barat', 'West Sumatra'), T('Kalimantan Timur', 'East Kalimantan'), T('Nusa Tenggara Barat', 'West Nusa Tenggara')] },
  { id: 'food-rawon-black', q: T('Bahan apa yang membuat kuah rawon berwarna hitam?', 'Which ingredient makes rawon soup black?'), a: T('Kluwek', 'Kluwek (keluak nut)'), wrong: [T('Kecap manis', 'Sweet soy sauce'), T('Tinta cumi', 'Squid ink'), T('Kopi', 'Coffee')] },
  { id: 'food-coto', q: T('Coto adalah makanan khas kota mana?', 'Coto is a signature dish of which city?'), a: 'Makassar', wrong: ['Manado', 'Ambon', 'Surabaya'] },

  // Geography & nature
  { id: 'geo-toba', q: T('Danau Toba terletak di provinsi mana?', 'Lake Toba is located in which province?'), a: T('Sumatera Utara', 'North Sumatra'), wrong: [T('Sumatera Barat', 'West Sumatra'), T('Aceh', 'Aceh'), T('Jambi', 'Jambi')] },
  { id: 'geo-komodo', q: T('Komodo hidup di alam liar di provinsi mana?', 'Komodo dragons live in the wild in which province?'), a: T('Nusa Tenggara Timur', 'East Nusa Tenggara'), wrong: [T('Bali', 'Bali'), T('Sulawesi Tengah', 'Central Sulawesi'), T('Kalimantan Timur', 'East Kalimantan')] },
  { id: 'geo-borobudur', q: T('Candi Borobudur terletak di provinsi mana?', 'Borobudur temple is located in which province?'), a: T('Jawa Tengah', 'Central Java'), wrong: [T('Jawa Timur', 'East Java'), T('Bali', 'Bali'), T('Jawa Barat', 'West Java')] },
  { id: 'geo-krakatau', q: T('Gunung Anak Krakatau berada di selat apa?', 'Anak Krakatau volcano lies in which strait?'), a: T('Selat Sunda', 'Sunda Strait'), wrong: [T('Selat Bali', 'Bali Strait'), T('Selat Malaka', 'Strait of Malacca'), T('Selat Makassar', 'Makassar Strait')] },
  { id: 'geo-bunaken', q: T('Taman laut Bunaken terletak di provinsi mana?', 'Bunaken marine park is in which province?'), a: T('Sulawesi Utara', 'North Sulawesi'), wrong: [T('Maluku', 'Maluku'), T('Bali', 'Bali'), T('Nusa Tenggara Barat', 'West Nusa Tenggara')] },
  { id: 'geo-puncakjaya', q: T('Gunung tertinggi di Indonesia, Puncak Jaya, ada di pulau mana?', "Indonesia's highest mountain, Puncak Jaya, is on which island?"), a: T('Papua (Nugini)', 'Papua (New Guinea)'), wrong: [T('Sumatera', 'Sumatra'), T('Jawa', 'Java'), T('Sulawesi', 'Sulawesi')] },
  { id: 'geo-kapuas', q: T('Sungai terpanjang di Indonesia adalah ...', 'The longest river in Indonesia is ...'), a: T('Sungai Kapuas', 'Kapuas River'), wrong: [T('Sungai Musi', 'Musi River'), T('Sungai Mahakam', 'Mahakam River'), T('Bengawan Solo', 'Bengawan Solo')] },
  { id: 'geo-rinjani', q: T('Gunung Rinjani berada di pulau mana?', 'Mount Rinjani is on which island?'), a: 'Lombok', wrong: ['Bali', 'Sumbawa', 'Flores'] },
  { id: 'geo-ikn', q: T('Ibu Kota Nusantara (IKN) dibangun di provinsi mana?', 'The new capital, Nusantara (IKN), is being built in which province?'), a: T('Kalimantan Timur', 'East Kalimantan'), wrong: [T('Kalimantan Tengah', 'Central Kalimantan'), T('Kalimantan Selatan', 'South Kalimantan'), T('Sulawesi Barat', 'West Sulawesi')] },

  // History & national symbols
  { id: 'hist-proklamasi', q: T('Kapan kemerdekaan Indonesia diproklamasikan?', "When was Indonesia's independence proclaimed?"), a: T('17 Agustus 1945', '17 August 1945'), wrong: [T('28 Oktober 1928', '28 October 1928'), T('1 Juni 1945', '1 June 1945'), T('10 November 1945', '10 November 1945')] },
  { id: 'hist-sumpah', q: T('Sumpah Pemuda diikrarkan pada tahun berapa?', 'In which year was the Youth Pledge (Sumpah Pemuda) made?'), a: '1928', wrong: ['1908', '1945', '1955'] },
  { id: 'hist-pahlawan', q: T('Hari Pahlawan diperingati setiap tanggal ...', "Heroes' Day (Hari Pahlawan) is commemorated on ..."), a: T('10 November', '10 November'), wrong: [T('21 April', '21 April'), T('17 Agustus', '17 August'), T('1 Oktober', '1 October')] },
  { id: 'hist-kartini', q: T('Hari Kartini diperingati setiap tanggal ...', 'Kartini Day is commemorated on ...'), a: T('21 April', '21 April'), wrong: [T('2 Mei', '2 May'), T('22 Desember', '22 December'), T('28 Oktober', '28 October')] },
  { id: 'hist-president', q: T('Siapa presiden pertama Republik Indonesia?', 'Who was the first president of Indonesia?'), a: 'Soekarno', wrong: ['Mohammad Hatta', 'Soeharto', 'B. J. Habibie'] },
  { id: 'hist-vp', q: T('Siapa wakil presiden pertama Republik Indonesia?', 'Who was the first vice president of Indonesia?'), a: 'Mohammad Hatta', wrong: ['Sutan Sjahrir', 'Adam Malik', 'Soeharto'] },
  { id: 'sym-anthem', q: T('Siapa pencipta lagu kebangsaan "Indonesia Raya"?', 'Who composed the national anthem "Indonesia Raya"?'), a: 'W. R. Supratman', wrong: ['Ismail Marzuki', 'C. Simanjuntak', 'Ki Hajar Dewantara'] },
  { id: 'sym-motto', q: T('Apa semboyan negara Indonesia?', "What is Indonesia's national motto?"), a: 'Bhinneka Tunggal Ika', wrong: ['Tut Wuri Handayani', 'Jalesveva Jayamahe', 'Gotong Royong'] },
  { id: 'sym-sila', q: T('Pancasila terdiri dari berapa sila?', 'How many principles (sila) does Pancasila have?'), a: '5', wrong: ['3', '4', '7'] },
  { id: 'sym-garuda', q: T('Lambang negara Indonesia adalah ...', "Indonesia's national emblem is ..."), a: 'Garuda Pancasila', wrong: [T('Harimau Sumatera', 'Sumatran tiger'), T('Burung Cenderawasih', 'Bird-of-paradise'), T('Komodo', 'Komodo dragon')] },
  { id: 'sym-currency', q: T('Apa mata uang resmi Indonesia?', "What is Indonesia's official currency?"), a: 'Rupiah', wrong: ['Ringgit', 'Baht', 'Peso'] },
  { id: 'sym-provinces', q: T('Sejak 2022, Indonesia memiliki berapa provinsi?', 'Since 2022, how many provinces does Indonesia have?'), a: '38', wrong: ['34', '36', '33'] }
];

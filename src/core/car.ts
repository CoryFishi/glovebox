/**
 * 'classic' is the OBD-II of US cars since 1996. 'newer' is SAE J1979-2, also
 * called OBD on UDS, which takes its place from model year 2027 and is already
 * in some 2025 and 2026 cars.
 */
export type Standard = 'classic' | 'newer';

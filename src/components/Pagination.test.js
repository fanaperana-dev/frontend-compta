import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { usePagination, BarrePagination } from './Pagination';

function Liste({ n }) {
  const liste = Array.from({ length: n }, (_, i) => `ligne-${i + 1}`);
  const pg = usePagination(liste, 50);
  return (<div>{pg.items.map(x => <p key={x}>{x}</p>)}<BarrePagination p={pg} /></div>);
}

test('affiche 50 lignes par page et permet de passer à la suivante', () => {
  render(<Liste n={120} />);
  expect(screen.getAllByText(/^ligne-/)).toHaveLength(50);
  expect(screen.getByText('ligne-1')).toBeTruthy();
  fireEvent.click(screen.getByText('Suivant →'));
  expect(screen.getByText('ligne-51')).toBeTruthy();
  fireEvent.click(screen.getByText('3'));
  expect(screen.getAllByText(/^ligne-/)).toHaveLength(20);
});

test('une petite liste est affichée entière, sans barre de pagination', () => {
  render(<Liste n={15} />);
  expect(screen.getAllByText(/^ligne-/)).toHaveLength(15);
  expect(screen.queryByText('Suivant →')).toBeNull();
});

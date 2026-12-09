'use client';

import { useState } from 'react';
import { Check, Input, Select, PhotoPicker, FormActions, actionClass, boxClass, secondaryClass, nextOrder, fieldClass } from './controls';
import { byDisplayOrder } from '@/lib/catalog';
import { menuPhoto } from '@/lib/menu-photo';
import { formatINR, type Catalog, type ManagedItem, type MenuCategory } from '@/lib/types';
import type { Mutation } from '@/lib/admin/changes';

export type Save = (change: Mutation, photo?: File | null) => Promise<boolean>;

export function MenuManager({ catalog, images, save, addOnOpen }: {
  catalog: Catalog; images: boolean; save: Save; addOnOpen: boolean;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState<string | null>(addOnOpen ? 'new' : null);
  const categories = [...catalog.categories].sort(byDisplayOrder);
  const items = catalog.items.filter(item => !item.archived).sort(byDisplayOrder);
  const photo = (item: ManagedItem) => menuPhoto({ ...item, category: categories.find(entry => entry.id === item.category_id) });
  const visible = items.filter(item => (!category || item.category_id === category)
    && item.name.toLowerCase().includes(search.trim().toLowerCase()));
  const remove = (item: ManagedItem) => {
    if (window.confirm(`Remove ${item.name} from the menu?`)) void save({ kind: 'archive-item', id: item.id });
  };

  return <div className="space-y-4">
    <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <Input label="Search dishes" type="search" value={search} onChange={event => setSearch(event.target.value)} />
      <Select label="Filter by category" value={category} onChange={setCategory}>
        <option value="">All categories</option>{categories.map(entry => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
      </Select>
      {!images && <button type="button" className={actionClass} onClick={() => setSelected('new')}>+ Add New Item</button>}
    </div>
    {selected === 'new' && <ItemForm categories={categories} next={nextOrder(items)} save={save} done={() => setSelected(null)} />}
    {!visible.length && <p className={boxClass}>No matching dishes.</p>}
    <ul className="space-y-2">{visible.map(item => <li key={item.id} className={boxClass}>
      <div className="flex flex-wrap items-center gap-3">
        <img src={photo(item)} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-lg object-cover" />
        <div className="min-w-0 flex-1">
          <h2 className="break-words font-semibold text-warm">{item.name}</h2>
          <p className="text-sm text-white/65">{categories.find(entry => entry.id === item.category_id)?.name} · {formatINR(item.price)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!images && <button type="button" aria-label={`${item.is_available ? 'Mark out of stock' : 'Mark available'}: ${item.name}`}
            onClick={() => void save({ kind: 'stock', id: item.id, is_available: !item.is_available })}
            className={`${secondaryClass} ${item.is_available ? '!text-green-300' : '!text-red-300'}`}>
            {item.is_available ? 'Available' : 'Out of Stock'}
          </button>}
          <button type="button" className={secondaryClass} onClick={() => setSelected(selected === item.id ? null : item.id)}>
            {images ? 'Replace Image' : 'Edit'}
          </button>
          {!images && <button className={secondaryClass} type="button" onClick={() => remove(item)}>Remove</button>}
        </div>
      </div>
      {selected === item.id && <div className="mt-4 border-t border-white/10 pt-4">
        {images
          ? <DishPhoto item={item} current={photo(item)} save={save} done={() => setSelected(null)} />
          : <ItemForm item={item} categories={categories} next={0} save={save} done={() => setSelected(null)} />}
      </div>}
    </li>)}</ul>
    {images && categories.length > 0 && <p className="text-sm text-white/60">Owners can replace shared photos in Categories.</p>}
  </div>;
}

function DishPhoto({ item, current, save, done }: { item: ManagedItem; current: string; save: Save; done: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  return <form className="space-y-3" onSubmit={async event => {
    event.preventDefault();
    if (file && await save({ kind: 'item-photo', id: item.id, image: 'replace' }, file)) done();
  }}>
    <PhotoPicker current={current} file={file} select={setFile} removeLabel="Use category photo"
      remove={item.image_url ? async () => { if (await save({ kind: 'item-photo', id: item.id, image: 'remove' })) done(); } : undefined} />
    <div className="flex gap-2">
      <button type="submit" className={actionClass} disabled={!file}>Save image</button>
      <button type="button" className={secondaryClass} onClick={done}>Cancel</button>
    </div>
  </form>;
}

function ItemForm({ item, categories, next, save, done }: {
  item?: ManagedItem; categories: MenuCategory[]; next: number; save: Save; done: () => void;
}) {
  const [name, setName] = useState(item?.name ?? '');
  const [category, setCategory] = useState(item?.category_id ?? categories[0]?.id ?? '');
  const [price, setPrice] = useState(item?.price.toString() ?? '');
  const [description, setDescription] = useState(item?.description ?? '');
  const [order, setOrder] = useState(String(item?.display_order ?? next));
  const [available, setAvailable] = useState(item?.is_available ?? true);
  const [featured, setFeatured] = useState(item?.is_featured ?? false);
  const [file, setFile] = useState<File | null>(null);
  const [remove, setRemove] = useState(false);
  const shared = categories.find(entry => entry.id === category)?.image_url;
  return <form className={`space-y-4 ${item ? '' : boxClass}`} onSubmit={async event => {
    event.preventDefault();
    if (await save({ kind: 'save-item', id: item?.id, name, category_id: category, price: Number(price),
      description, display_order: Number(order), is_available: available, is_featured: featured,
      image: file ? 'replace' : remove ? 'remove' : 'keep' }, file)) done();
  }}>
    <h2 className="font-display text-xl font-bold">{item ? 'Edit dish' : 'Add menu item'}</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      <Input label="Dish name" required maxLength={120} value={name} onChange={event => setName(event.target.value)} />
      <Select label="Category" value={category} onChange={setCategory}>
        {!categories.length && <option value="">Add a category first</option>}
        {categories.map(entry => <option key={entry.id} value={entry.id}>{entry.name}{entry.is_active ? '' : ' (hidden)'}</option>)}
      </Select>
      <Input label="Price (₹)" type="number" required min="0" max="100000" step="0.01" value={price} onChange={event => setPrice(event.target.value)} />
      <Input label="Display order" type="number" required min="0" max="100000" value={order} onChange={event => setOrder(event.target.value)} />
    </div>
    <label className="block text-sm text-white/80">Description
      <textarea className={fieldClass} rows={3} maxLength={1000} value={description} onChange={event => setDescription(event.target.value)} />
    </label>
    <div className="flex flex-wrap gap-x-6">
      <Check label="Available" checked={available} onChange={setAvailable} />
      <Check label="Featured on homepage" checked={featured} onChange={setFeatured} />
    </div>
    <PhotoPicker current={(!remove && item?.image_url) || shared} file={file} select={setFile}
      remove={item?.image_url && !remove ? () => { setRemove(true); setFile(null); } : undefined} removeLabel="Use category photo" />
    <FormActions cancel={done} label={item ? 'Save changes' : 'Save Item'} />
  </form>;
}

export function CategoriesManager({ catalog, save, owner }: { catalog: Catalog; save: Save; owner: boolean }) {
  const [selected, setSelected] = useState<string | null>(null);
  const ordered = [...catalog.categories].sort(byDisplayOrder);
  return <div className="space-y-3">
    {owner && <button className={actionClass} type="button" onClick={() => setSelected('new')}>+ Add Category</button>}
    {selected === 'new' && <CategoryForm save={save} next={nextOrder(ordered)} done={() => setSelected(null)} />}
    {ordered.map(category => {
      const count = catalog.items.filter(item => !item.archived && item.category_id === category.id).length;
      return <article key={category.id} className={boxClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 className="font-bold">{category.name}</h2><p className="text-sm text-white/65">
            {count} dishes · {category.is_active ? 'Shown' : 'Hidden'} · Order {category.display_order}</p>
          </div>
          {owner && <div className="flex gap-2">
            <button type="button" className={secondaryClass} onClick={() => setSelected(selected === category.id ? null : category.id)}>Edit</button>
            <button type="button" className={secondaryClass} disabled={count > 0} title={count ? 'Move the dishes first' : undefined}
              onClick={() => { if (window.confirm(`Remove ${category.name}?`)) void save({ kind: 'delete-category', id: category.id }); }}>Delete</button>
          </div>}
        </div>
        {selected === category.id && <CategoryForm category={category} next={0} save={save} done={() => setSelected(null)} />}
      </article>;
    })}
  </div>;
}

function CategoryForm({ category, next, save, done }: {
  category?: MenuCategory; next: number; save: Save; done: () => void;
}) {
  const [name, setName] = useState(category?.name ?? '');
  const [order, setOrder] = useState(String(category?.display_order ?? next));
  const [active, setActive] = useState(category?.is_active ?? true);
  const [file, setFile] = useState<File | null>(null);
  const [remove, setRemove] = useState(false);
  return <form className={`space-y-3 ${category ? 'mt-4 border-t border-white/10 pt-4' : boxClass}`} onSubmit={async event => {
    event.preventDefault();
    if (await save({ kind: 'save-category', id: category?.id, name, display_order: Number(order),
      is_active: active, image: file ? 'replace' : remove ? 'remove' : 'keep' }, file)) done();
  }}>
    <div className="grid gap-3 sm:grid-cols-2">
      <Input label="Category name" required maxLength={120} value={name} onChange={event => setName(event.target.value)} />
      <Input label="Display order" type="number" required min="0" max="100000" value={order} onChange={event => setOrder(event.target.value)} />
    </div>
    <Check label="Show on public menu" checked={active} onChange={setActive} />
    <PhotoPicker current={remove ? null : category?.image_url} file={file} select={setFile}
      remove={!remove && category?.image_url ? () => { setRemove(true); setFile(null); } : undefined} />
    <FormActions cancel={done} />
  </form>;
}

'use client'

import { useState } from 'react'
import { ArrowRight, FlaskConical, Leaf, Star } from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { cn } from '@/lib/utils'

import { routineHeroCopy, routineProof, routineSteps } from "@/components/data/storefront-hero-12-data"
import { StorefrontHero12CausticStage, type CausticsOptions } from './storefront-hero-12-caustic-stage'

export type { CausticsOptions }

/**
 * A skincare hero built around the question shoppers actually arrive with.
 *
 * Not "is this nice" but "what is in it, and what order does it go in". So the routine is the
 * navigation, and it is laid out the way a routine is actually read: the five steps run down the
 * left as a numbered list you could follow with a finger, the selected product stands in the
 * middle, and what it is doing and what it is made of sits on the right.
 *
 * The headline is above all three columns rather than inside one of them. That is the difference
 * between an editorial page and the split hero — copy on one side, picture on the other — that
 * every other block in this section already is. Here the type sets the tone once, at full width,
 * and then gets out of the way of the thing being explained.
 *
 * There is exactly one effect and it lives inside the stage: caustic light over the photograph,
 * see `storefront-hero-12-caustics-shader`. Nothing washes over the copy, which is why the copy
 * sits on a plain surface and stays readable at any theme, at any contrast setting, and with the
 * effect switched off entirely (`caustics={{ enabled: false }}`).
 *
 * The section works with JavaScript disabled down to the first step, because the selected step is
 * real state with a real default rather than something the animation owns.
 */
export function StorefrontHero12({ caustics }: { caustics?: CausticsOptions } = {}) {
  const [selectedId, setSelectedId] = useState(routineSteps[0].id)
  const reduceMotion = useReducedMotion()

  const selected = routineSteps.find(step => step.id === selectedId) ?? routineSteps[0]

  return (
    <section aria-labelledby='storefront-hero-12-heading' className='bg-background relative isolate w-full'>
      <div className='mx-auto w-full max-w-7xl px-4 pt-16 pb-12 sm:px-6 lg:px-8 lg:pt-24 lg:pb-16'>
        <div className='flex max-w-4xl flex-col'>
          <Badge variant='outline' className='h-7 w-fit gap-2 rounded-full px-3'>
            <Leaf aria-hidden='true' />
            {routineHeroCopy.eyebrow}
          </Badge>

          <h1
            id='storefront-hero-12-heading'
            className='mt-6 text-4xl leading-[1.02] font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl'
          >
            {routineHeroCopy.headline.lead} <span className='text-primary'>{routineHeroCopy.headline.accent}</span>
          </h1>

          <p className='text-muted-foreground mt-6 max-w-2xl text-base text-pretty sm:text-lg'>
            {routineHeroCopy.lede}
          </p>
        </div>

        <div className='mt-12 grid grid-cols-1 gap-8 lg:mt-16 lg:grid-cols-12 lg:gap-10'>
          {/*
            The steps as a list running down the page, not a row of pills. Order is the thing
            being chosen here, and a vertical list is the only shape that says "first, then, then"
            without having to write the words. A ToggleGroup carries the pressed state, the roving
            focus and the single-select semantics that a hand-built list otherwise has to fake.
          */}
          <div className='flex flex-col gap-3 lg:col-span-4'>
            <span className='text-muted-foreground text-xs tracking-[0.18em] uppercase'>
              {routineHeroCopy.stepHint}
            </span>

            <ToggleGroup
              orientation='vertical'
              spacing={2}
              value={[selectedId]}
              onValueChange={value => {
                if (value.length > 0) {
                  setSelectedId(value[0])
                }
              }}
              aria-label='Choose a NewGen production platform'
              className='w-full'
            >
              {routineSteps.map(step => {
                const isSelected = step.id === selectedId

                return (
                  <ToggleGroupItem
                    key={step.id}
                    value={step.id}
                    variant='outline'
                    aria-label={`Step ${step.step}, ${step.name}, ${step.price}`}
                    className={cn(
                      'h-auto w-full cursor-pointer justify-start gap-4 rounded-xl px-4 py-3.5 text-left',
                      'data-pressed:border-primary data-pressed:bg-primary/5 data-pressed:text-foreground'
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-7 shrink-0 items-center justify-center rounded-full font-mono text-xs tabular-nums',
                        isSelected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                      )}
                      aria-hidden='true'
                    >
                      {step.step}
                    </span>

                    <span className='flex min-w-0 flex-col'>
                      <span className='truncate text-sm font-medium'>{step.name}</span>
                      <span className='text-muted-foreground text-xs'>{step.role}</span>
                    </span>

                    <span className='ms-auto text-sm font-semibold tabular-nums'>{step.price}</span>
                  </ToggleGroupItem>
                )
              })}
            </ToggleGroup>
          </div>

          <div className='lg:col-span-5'>
            <div className='relative'>
              <StorefrontHero12CausticStage
                src={selected.image}
                alt={selected.imageAlt}
                options={caustics}
                className='border-border bg-muted aspect-4/5 w-full rounded-3xl border shadow-2xl'
              />

              {/*
                The step number, over the picture rather than beside it, so the stage says which of
                the five it is showing. Its own solid surface, because a translucent chip over a
                moving caustic is unreadable exactly when the light passes behind it.
              */}
              <div className='bg-background border-border absolute top-4 left-4 flex items-center gap-2 rounded-full border py-1.5 pe-4 ps-1.5 shadow-lg'>
                <span className='bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-full font-mono text-xs tabular-nums'>
                  {selected.step}
                </span>
                <span className='text-xs font-medium tracking-[0.14em] uppercase'>{selected.role}</span>
              </div>
            </div>
          </div>

          {/*
            What the selected step does, and the trial figures under it. `aria-live` because the
            list changes this: someone moving through the steps with a screen reader open has to
            hear what changed, and the toggle itself only announces that it was pressed.
          */}
          <div className='flex flex-col gap-8 lg:col-span-3' aria-live='polite'>
            {/*
              No `AnimatePresence`, and no exit animation. In `mode="wait"` the outgoing step has
              to finish leaving before the incoming one starts, so a 240ms fade costs the shopper
              half a second of looking at nothing — and because the panel is in normal flow, the
              collapse to zero height and back yanked everything below it up and down on the way.

              Keying the element is enough: React remounts it, the new copy is on screen in the
              same frame it was asked for, and the fade only softens its arrival.
            */}
            <motion.div
              key={selected.id}
              initial={reduceMotion ? undefined : { opacity: 0, y: 4 }}
              animate={reduceMotion ? undefined : { opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className='flex flex-col gap-4'
            >
              <div className='flex flex-col gap-1'>
                <span className='text-muted-foreground font-mono text-[0.625rem] tracking-[0.18em] uppercase'>
                  Step {selected.step} · {selected.role}
                </span>
                <span className='text-lg font-semibold tracking-tight'>{selected.name}</span>
              </div>

              {/*
                Reserved height for the longest claim in the set. The claims run two to three
                lines depending on the step, and without a floor the trial figures underneath
                shuffle up and down every time a step is chosen.
              */}
              <p className='text-muted-foreground text-sm text-pretty lg:min-h-15'>{selected.claim}</p>

              <ul className='flex flex-col gap-2'>
                {selected.ingredients.map(ingredient => (
                  <li key={ingredient.name} className='border-border flex items-center gap-2 border-b pb-2 text-xs'>
                    <FlaskConical className='text-muted-foreground size-3.5 shrink-0' aria-hidden='true' />
                    <span className='font-medium'>{ingredient.name}</span>
                    <span className='text-muted-foreground ms-auto font-mono tabular-nums'>{ingredient.strength}</span>
                  </li>
                ))}
              </ul>
            </motion.div>

            {/*
              Three across until the column narrows, one under another once it does.

              Between `sm` and `lg` this panel is the full width of the section, so a stacked list
              of three short figures left a third of the page empty beside every caption. In the
              `lg` three-column body the same panel is a narrow rail, where a row would break each
              figure onto its own line — hence the switch back at `lg`, not a single choice.
            */}
            <dl className='grid grid-cols-1 gap-5 sm:grid-cols-3 lg:grid-cols-1'>
              {routineProof.map(proof => (
                <div key={proof.label} className='flex flex-col gap-0.5'>
                  <dd className='text-2xl font-semibold tracking-tight tabular-nums'>{proof.value}</dd>
                  <dt className='text-muted-foreground text-xs text-pretty'>{proof.label}</dt>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>

      {/*
        The buttons in a bar of their own at full width, rather than inside the copy block. In a
        three-column body there is no one column they belong to — putting them under the steps
        would read as "buy this step".
      */}
      <div className='border-border border-t'>
        <div className='mx-auto flex w-full max-w-7xl flex-col items-start gap-5 px-4 py-6 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8'>
          <p className='text-muted-foreground flex items-center gap-1.5 text-sm'>
            <Star className='fill-primary text-primary size-4' aria-hidden='true' />
            <span className='text-foreground font-medium'>{routineHeroCopy.rating}</span>
            {routineHeroCopy.ratingLabel}
          </p>

          <div className='flex w-full flex-col gap-3 sm:w-auto sm:flex-row'>
            <Button
              size='lg'
              className='h-12 w-full cursor-pointer rounded-full px-7 text-base sm:w-auto'
              nativeButton={false}
              render={<a href={routineHeroCopy.primaryCta.href} />}
            >
              {routineHeroCopy.primaryCta.label}
              <ArrowRight data-icon='inline-end' aria-hidden='true' />
            </Button>
            <Button
              size='lg'
              variant='outline'
              className='h-12 w-full cursor-pointer rounded-full px-7 text-base sm:w-auto'
              nativeButton={false}
              render={<a href={routineHeroCopy.secondaryCta.href} />}
            >
              {routineHeroCopy.secondaryCta.label}
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}

export default StorefrontHero12

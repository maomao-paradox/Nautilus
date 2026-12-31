import { useEffect, useRef, useState } from 'react'
import Artwork from './Artwork'
import { works as sculptures } from './sculpture'
import Genesis, { Hands } from './Genesis'

const works = [{ name: 'Genesis', title: '创世纪', accent: '#ffb664' }, ...sculptures]

function linkedWork() {
  const slug = window.location.hash.slice(1).toLowerCase()
  return Math.max(
    0,
    works.findIndex((work) => work.name.toLowerCase() === slug),
  )
}

const paths = {
  index: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  external: 'M5 19 19 5M6 5h13v13',
  close: 'M5 5l14 14M19 5 5 19',
  expand: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  previous: 'M21 12H3m8-8-8 8 8 8',
  next: 'M3 12h18m-8-8 8 8-8 8',
  pause: 'M7 5h3v14H7zM14 5h3v14h-3z',
  play: 'M6 4v16l13-8z',
}

function Icon({ name }: { name: keyof typeof paths }) {
  const filled = name === 'play' || name === 'pause'
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="20"
      height="20"
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth="1.65"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}

const number = (n: number) => String(n).padStart(2, '0')
type Panel = 'index' | 'about'

export default function App() {
  const [index, setIndex] = useState(linkedWork)
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [immersive, setImmersive] = useState(false)
  const [panel, setPanel] = useState<Panel | null>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const enter = useRef<HTMLButtonElement>(null)
  const exit = useRef<HTMLButtonElement>(null)
  const work = works[index]

  useEffect(() => {
    const onHashChange = () => setIndex(linkedWork())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    if (index !== linkedWork()) window.location.replace('#' + work.name.toLowerCase())
  }, [index, work])

  function move(step: number) {
    setIndex((current) => (current + works.length + step) % works.length)
  }

  useEffect(() => {
    if (panel) dialog.current?.showModal()
  }, [panel])

  useEffect(() => {
    if (panel) return
    function navigate(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (event.target instanceof HTMLInputElement && event.key !== 'Escape') return
      if (event.key === 'ArrowRight') move(1)
      if (event.key === 'ArrowLeft') move(-1)
      if (event.key === 'Escape' && immersive) {
        setImmersive(false)
        requestAnimationFrame(() => enter.current?.focus())
      }
    }
    window.addEventListener('keydown', navigate)
    return () => window.removeEventListener('keydown', navigate)
  }, [panel, immersive])

  function toggleView() {
    const target = immersive ? enter : exit
    setImmersive(!immersive)
    requestAnimationFrame(() => target.current?.focus())
  }

  return (
    <div
      className={`gallery${immersive ? ' immersive' : ''}${index === 0 ? ' dark' : ''}`}
      style={{ '--accent': work.accent } as React.CSSProperties}
    >
      <header>
        <div className="brand">
          <img src="/mark.svg" alt="" />
          Forma
        </div>
        {immersive ? (
          <button ref={exit} onClick={toggleView}>
            <Icon name="close" />
            退出沉浸
          </button>
        ) : (
          <nav aria-label="主导航">
            <button onClick={() => setPanel('index')}>
              <Icon name="index" />
              作品索引
            </button>
            <button onClick={() => setPanel('about')}>
              关于
              <Icon name="external" />
            </button>
          </nav>
        )}
      </header>

      {index === 0 ? (
        <Genesis
          playing={playing && !panel}
          onPlay={() => setPlaying(!playing)}
          immersive={immersive}
          onExpand={toggleView}
          expandRef={enter}
        />
      ) : (
        <>
          <main>
            <div className="copy">
              <div className="intro" aria-live="polite">
                <p className="eyebrow">
                  MOTION STUDY <span>/</span> {work.title}
                </p>
                <h1 key={work.name}>{work.name}</h1>
                <p className="description">{sculptures[index - 1].description}</p>
              </div>
              <button className="enter" ref={enter} onClick={toggleView}>
                沉浸观看
                <Icon name="expand" />
              </button>
            </div>
            <div className="stage">
              <Artwork key={index} index={index - 1} playing={playing && !panel} />
            </div>
          </main>

          <footer>
            <div className="switcher">
              <button className="circle" aria-label="上一件作品" onClick={() => move(-1)}>
                <Icon name="previous" />
              </button>
              <button className="circle" aria-label="下一件作品" onClick={() => move(1)}>
                <Icon name="next" />
              </button>
              <div className="counter" aria-live="polite">
                {number(index + 1)}
                <span className="track">
                  <span style={{ width: ((index + 1) / works.length) * 100 + '%' }} />
                </span>
                <span>{number(works.length)}</span>
              </div>
            </div>
            <button className="playback" onClick={() => setPlaying(!playing)}>
              {playing ? '暂停动画' : '播放动画'}
              <span className="circle">
                <Icon name={playing ? 'pause' : 'play'} />
              </span>
            </button>
          </footer>
        </>
      )}

      <dialog
        ref={dialog}
        aria-labelledby="panel-heading"
        onClose={() => setPanel(null)}
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close()
        }}
      >
        <div className="panel">
          <div className="panel-heading">
            <h2 id="panel-heading">{panel === 'index' ? '作品索引' : '关于 Forma'}</h2>
            <button className="circle" aria-label="关闭" onClick={() => dialog.current?.close()}>
              <Icon name="close" />
            </button>
          </div>
          {panel === 'index' ? (
            <>
              {works.map((item, i) => (
                <button
                  className="entry"
                  key={item.name}
                  aria-current={i === index}
                  onClick={() => {
                    setIndex(i)
                    dialog.current?.close()
                  }}
                >
                  {i === 0 ? (
                    <div className="thumbnail">
                      <Hands />
                    </div>
                  ) : (
                    <Artwork index={i - 1} playing={false} />
                  )}
                  <strong>{item.name}</strong>
                  {item.title}
                  {i === index ? <span>当前</span> : <Icon name="next" />}
                </button>
              ))}
              <a className="entry dial-link" href="./astrolabe.html">
                <svg viewBox="-50 -35 100 70" aria-hidden="true" fill="none" stroke="#ffcd83">
                  <g transform="rotate(8) scale(1 .63)">
                    <circle r="43" />
                    <circle r="37" strokeDasharray="1 2" />
                    <path d="M0-32 23 23-32 0 23-23 0 32-23-23 32 0-23 23Z" />
                    <circle r="8" fill="#ffcd83" />
                  </g>
                </svg>
                <strong>Astrolabe</strong>星盘法阵
                <Icon name="external" />
              </a>
            </>
          ) : (
            <>
              <p>
                Forma
                是一组关于几何与运动的视觉实验。《创世纪》用直线、圆弧和网点勾勒双手。《流变》《潮汐》和《环绕》探索切片的运动，《失真》让黑色球体在信号干扰中短暂错位。
              </p>
              <p>拖动时间轴可以查看《创世纪》的每一帧。使用左右方向键切换作品，按 Esc 退出沉浸观看。</p>
            </>
          )}
        </div>
      </dialog>
    </div>
  )
}
